import { items, snapshots } from "@diagramcn/db/schema";
import { eq, like } from "drizzle-orm";
import assert from "node:assert/strict";
import { after, describe, test } from "node:test";

import type { ResolvedNode } from "@/lib/registry/resolve";

import { db } from "@/db";
import {
  formatChangeCursor,
  getRecentChanges,
  parseChangeCursor,
} from "@/lib/tracking/changes";
import { recordCheck, recordNode, trackNodes } from "@/lib/tracking/track";

const namespace = `@test-${Date.now()}`;

function createNode(name: string, description: string): ResolvedNode {
  const specifier = `${namespace}/${name}`;
  const url = `https://example.com/${name}.json`;
  return {
    id: url,
    specifier,
    url,
    namespace,
    depth: 0,
    style: "",
    item: { name, type: "registry:ui", description },
    error: null,
  };
}

async function getItem(name: string) {
  const [item] = await db!
    .select()
    .from(items)
    .where(eq(items.specifier, `${namespace}/${name}`));
  assert.ok(item);
  return item;
}

describe("tracking", { skip: !db && "DATABASE_URL is not set" }, () => {
  after(async () => {
    await db?.delete(items).where(like(items.specifier, `${namespace}/%`));
    await db?.$client.end();
  });

  test("counts a version Postgres rejects as a failed check", async () => {
    await recordNode(createNode("broken", "one"));
    const before = await getItem("broken");

    const result = await recordCheck(createNode("broken", "\0"), db!);

    const item = await getItem("broken");
    assert.equal(result, "failed");
    assert.equal(item.failureCount, 1);
    assert.equal(item.latestHash, before.latestHash);
    assert.ok(item.lastCheckedAt! > before.lastCheckedAt!);
  });

  test("ignores cursors Postgres can't read", () => {
    for (const time of ["2026-02-30", "0000-01-01", "9999-99-99"]) {
      assert.equal(parseChangeCursor(`${time}T00:00:00.000Z_abc`), undefined);
    }
  });

  test("leaves tracked items to the crawl on page views", async () => {
    const headers = new Headers({ "x-forwarded-for": namespace });
    await trackNodes([createNode("viewed", "new")], headers);
    const { latestHash } = await getItem("viewed");
    assert.ok(latestHash);

    await trackNodes([createNode("viewed", "stale cached copy")], headers);

    assert.equal((await getItem("viewed")).latestHash, latestHash);
  });

  test("pages through changes that share a timestamp", async () => {
    const names = ["a", "b", "c", "d", "e"];
    for (const name of names) {
      await recordNode(createNode(name, "one"));
      const { id } = await getItem(name);
      await db!
        .update(snapshots)
        .set({ fetchedAt: new Date("2026-01-01") })
        .where(eq(snapshots.itemId, id));
      await db!.insert(snapshots).values({
        itemId: id,
        hash: "two",
        item: { name, description: "two" },
        fetchedAt: new Date("2026-01-02"),
      });
    }

    const seen: string[] = [];
    let before: ReturnType<typeof parseChangeCursor>;
    for (let page = 0; page < 3; page++) {
      const changes = await getRecentChanges({ namespace, before, limit: 2 });
      seen.push(...(changes ?? []).map((change) => change.name));
      const last = changes?.at(-1);
      assert.ok(last);
      before = parseChangeCursor(formatChangeCursor(last));
    }

    assert.deepEqual(seen.sort(), names);
  });
});
