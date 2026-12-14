import { blobs, items, snapshots } from "@diagramcn/db/schema";
import { and, asc, eq, inArray, isNotNull, ne, sql } from "drizzle-orm";

import { db as defaultDb, type Db } from "@/db";
import { env } from "@/env";
import { mapWithConcurrency } from "@/lib/map-with-concurrency";
import { checkRateLimit } from "@/lib/rate-limit";
import { listRegistryItems } from "@/lib/registry/browse";
import { type ResolvedNode, resolveRegistryItem } from "@/lib/registry/resolve";
import {
  getIsValidSpecifier,
  SHADCN_NAMESPACE,
} from "@/lib/registry/specifier";
import { shadcnStyles, TAILWIND_V3_STYLES } from "@/lib/registry/styles";
import {
  backfillItem,
  GitHubRateLimitError,
  getItemsToBackfill,
} from "@/lib/tracking/backfill";
import { createItemSnapshot } from "@/lib/tracking/snapshot";

export const isTrackingEnabled = defaultDb !== null;

/** `added` is an item's first version; `changed` a new one after that. */
type RecordResult = "added" | "changed" | "unchanged" | "failed";

function getItemName(node: ResolvedNode) {
  return node.item?.name ?? node.specifier.split("/").pop() ?? node.specifier;
}

// Errors can quote registry content, which Postgres may refuse to store.
function getStoredError(error: string | null) {
  return (error ?? "Unknown error").replaceAll("\0", "").slice(0, 500);
}

/**
 * Upserts the item and stores a snapshot when its content hash differs from
 * the latest one. The hash swap and the snapshot insert share a transaction,
 * so concurrent recordings of the same version store it once.
 */
export async function recordNode(
  node: ResolvedNode,
  db: Db | null = defaultDb,
): Promise<RecordResult> {
  if (!db) return "unchanged";

  const now = new Date();

  if (!node.item) {
    await db
      .update(items)
      .set({
        lastCheckedAt: now,
        lastError: getStoredError(node.error),
        failureCount: sql`${items.failureCount} + 1`,
      })
      .where(
        and(eq(items.specifier, node.specifier), eq(items.style, node.style)),
      );
    return "failed";
  }

  const snapshot = createItemSnapshot(node.item);

  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(items)
      .values({
        specifier: node.specifier,
        style: node.style,
        namespace: node.namespace,
        name: getItemName(node),
        url: node.url,
        lastCheckedAt: now,
      })
      .onConflictDoUpdate({
        target: [items.specifier, items.style],
        set: {
          name: getItemName(node),
          url: node.url,
          lastCheckedAt: now,
          lastError: null,
          failureCount: 0,
        },
      })
      // The upsert leaves latestHash alone, so this is the previous one.
      .returning({ id: items.id, latestHash: items.latestHash });

    if (!row) throw new Error(`Failed to upsert ${node.specifier}`);

    const [changed] = await tx
      .update(items)
      .set({ latestHash: snapshot.hash, lastChangedAt: now })
      .where(
        and(
          eq(items.id, row.id),
          sql`${items.latestHash} is distinct from ${snapshot.hash}`,
        ),
      )
      .returning({ id: items.id });

    if (!changed) return "unchanged";

    if (snapshot.blobs.size > 0) {
      await tx
        .insert(blobs)
        .values(
          [...snapshot.blobs].map(([hash, content]) => ({ hash, content })),
        )
        .onConflictDoNothing();
    }

    await tx.insert(snapshots).values({
      itemId: row.id,
      hash: snapshot.hash,
      item: snapshot.item,
      fetchedAt: now,
    });

    return row.latestHash === null ? "added" : "changed";
  });
}

/**
 * Records a crawled node. One that can't be stored counts as a failed check,
 * since an item that's never marked as checked stays first in the queue.
 */
export async function recordCheck(
  node: ResolvedNode,
  db: Db,
): Promise<RecordResult> {
  return recordNode(node, db).catch((error: unknown) => {
    console.error(`Failed to record ${node.specifier}:`, error);
    return recordNode(
      { ...node, item: null, error: "This version couldn't be stored" },
      db,
    ).catch(() => "failed" as const);
  });
}

// Third-party registries serve whatever they like under any name or URL, and
// every stored item is crawled from then on.
const TRACK_LIMIT = { limit: 200, windowMs: 10 * 60 * 1000 };

function getIsThirdParty(node: ResolvedNode) {
  return node.namespace !== SHADCN_NAMESPACE;
}

/**
 * Starts tracking the items a page view resolved. Tracked ones are left to
 * the crawl: pages read through a cache, so recording them here could store
 * an old version as a new change. Past the limit, a client's third-party
 * items still render but aren't stored.
 */
export async function trackNodes(
  nodes: ResolvedNode[],
  headers: Pick<Headers, "get">,
) {
  const resolved = nodes.filter((node) => node.item);
  if (!defaultDb || resolved.length === 0) return;

  const tracked = await defaultDb
    .select({ specifier: items.specifier, style: items.style })
    .from(items)
    .where(
      and(
        inArray(
          items.specifier,
          resolved.map((node) => node.specifier),
        ),
        isNotNull(items.latestHash),
      ),
    );
  const trackedKeys = new Set(
    tracked.map(({ specifier, style }) => `${style}\n${specifier}`),
  );
  const added = resolved.filter(
    (node) => !trackedKeys.has(`${node.style}\n${node.specifier}`),
  );

  const cost = added.filter(getIsThirdParty).length;
  const canTrackThirdParty =
    cost === 0 ||
    (await checkRateLimit(headers, "track-items", { ...TRACK_LIMIT, cost })).ok;

  await Promise.all(
    added
      .filter((node) => canTrackThirdParty || !getIsThirdParty(node))
      .map((node) =>
        recordNode(node).catch((error: unknown) => {
          console.error(`Failed to record ${node.specifier}:`, error);
        }),
      ),
  );
}

// Every current style, so any project can sync against real history. The
// Tailwind v3 styles are tracked once someone opens or syncs an item in them.
const SEEDED_STYLES = shadcnStyles
  .map((style) => style.name)
  .filter((name) => !TAILWIND_V3_STYLES.has(name));

const MAX_NAME_LENGTH = 256;
// One index per registry, so this rarely hits the same host twice at once.
const SEED_CONCURRENCY = 8;

async function listTrackableItems(namespace: string, style?: string) {
  const registryItems = await listRegistryItems(namespace, style, {
    isFresh: true,
  }).catch(() => null);
  return (registryItems ?? []).filter(
    ({ name }) =>
      name.length <= MAX_NAME_LENGTH &&
      getIsValidSpecifier(`${namespace}/${name}`),
  );
}

/** Makes sure every official shadcn item is tracked, even if never inspected. */
async function seedShadcnItems(db: Db) {
  let seeded = 0;

  await mapWithConcurrency(SEEDED_STYLES, SEED_CONCURRENCY, async (style) => {
    const shadcnItems = await listTrackableItems(SHADCN_NAMESPACE, style);
    if (shadcnItems.length === 0) return;

    const inserted = await db
      .insert(items)
      .values(
        shadcnItems.map((item) => ({
          specifier: `${SHADCN_NAMESPACE}/${item.name}`,
          style,
          namespace: SHADCN_NAMESPACE,
          name: item.name,
        })),
      )
      .onConflictDoNothing()
      .returning({ id: items.id });
    seeded += inserted.length;
  });

  return seeded;
}

// Bounds one registry's share of the daily crawl.
const MAX_ITEMS_PER_REGISTRY = 500;

/**
 * Tracks every item of each third-party registry someone has used. Items
 * are tracked once anyone opens, syncs or adds one, but a registry's other
 * items would otherwise never show up in its changes.
 */
async function seedFollowedRegistries(db: Db) {
  const rows = await db
    .selectDistinct({ namespace: items.namespace })
    .from(items)
    .where(
      and(isNotNull(items.namespace), ne(items.namespace, SHADCN_NAMESPACE)),
    );

  let seeded = 0;
  await mapWithConcurrency(rows, SEED_CONCURRENCY, async ({ namespace }) => {
    if (!namespace) return;
    const registryItems = await listTrackableItems(namespace);
    if (registryItems.length === 0) return;

    const inserted = await db
      .insert(items)
      .values(
        registryItems.slice(0, MAX_ITEMS_PER_REGISTRY).map((item) => ({
          specifier: `${namespace}/${item.name}`,
          namespace,
          name: item.name,
        })),
      )
      .onConflictDoNothing()
      .returning({ id: items.id });
    seeded += inserted.length;
  });

  return seeded;
}

export interface CrawlOptions {
  /** Most items to check in one run, least recently checked first. */
  limit?: number;
  /** Requests in flight at once, kept low to go easy on registries. */
  concurrency?: number;
  /** Re-read registry indexes for new items first. Once a day is plenty. */
  seed?: boolean;
}

/**
 * Items per hourly run. Runs rotate through everything, least recently
 * checked first, so this sets how often each item is checked (about every
 * 10 hours at ~5,000 items) and keeps each run well inside the function
 * time limit as more registries are followed.
 */
export const CRAWL_BATCH_SIZE = 500;

export interface CrawlResult {
  seeded: number;
  checked: number;
  /** Items whose first version was stored this run. */
  added: number;
  /** Items that changed upstream, e.g. `@shadcn/button (base-nova)`. */
  changed: string[];
  failed: { specifier: string; error: string }[];
  /** Items whose older versions were imported from git this run. */
  backfilled: string[];
  durationMs: number;
}

export async function crawl(
  { limit = CRAWL_BATCH_SIZE, concurrency = 4, seed = true }: CrawlOptions = {},
  db: Db | null = defaultDb,
): Promise<CrawlResult> {
  if (!db) throw new Error("DATABASE_URL is not set");

  const start = Date.now();
  const seeded = seed
    ? (await seedShadcnItems(db)) + (await seedFollowedRegistries(db))
    : 0;

  const due = await db
    .select({ specifier: items.specifier, style: items.style })
    .from(items)
    .orderBy(sql`${items.lastCheckedAt} asc nulls first`, asc(items.id))
    .limit(limit);

  const changed: string[] = [];
  const failed: CrawlResult["failed"] = [];
  let added = 0;

  await mapWithConcurrency(due, concurrency, async ({ specifier, style }) => {
    const label = style ? `${specifier} (${style})` : specifier;
    const node = await resolveRegistryItem(specifier, {
      shadcnStyle: style || undefined,
      isFresh: true,
    });
    const result = await recordCheck(node, db);

    if (result === "added") added++;
    if (result === "changed") changed.push(label);
    if (result === "failed") {
      failed.push({
        specifier: label,
        error: node.error ?? "This version couldn't be stored",
      });
    }
  });

  // Import history a few items at a time, within GitHub's rate limit.
  const backfilled: string[] = [];
  for (const specifier of await getItemsToBackfill(
    env.GITHUB_TOKEN ? 50 : 5,
    db,
  )) {
    try {
      const result = await backfillItem(specifier, db);
      if (result.status === "done") backfilled.push(specifier);
    } catch (error) {
      if (error instanceof GitHubRateLimitError) break;
      failed.push({
        specifier,
        error: `Backfill: ${error instanceof Error ? error.message : "failed"}`,
      });
    }
  }

  return {
    seeded,
    backfilled,
    checked: due.length,
    added,
    changed,
    failed,
    durationMs: Date.now() - start,
  };
}
