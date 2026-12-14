import { rateLimits } from "@diagramcn/db/schema";
import { like } from "drizzle-orm";
import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import { setTimeout } from "node:timers/promises";

import { db } from "@/db";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const name = `test-${Date.now()}`;

function getHeaders(ip: string) {
  return new Headers({ "x-forwarded-for": `${ip}, 10.0.0.1` });
}

describe("getClientIp", () => {
  test("uses the first forwarded address", () => {
    assert.equal(getClientIp(getHeaders("203.0.113.7")), "203.0.113.7");
    assert.equal(getClientIp(new Headers()), "unknown");
  });
});

describe("checkRateLimit", { skip: !db && "DATABASE_URL is not set" }, () => {
  after(async () => {
    await db?.delete(rateLimits).where(like(rateLimits.key, `${name}%`));
    await db?.$client.end();
  });

  test("allows the limit, then rejects until the window resets", async () => {
    const limit = { limit: 2, windowMs: 1000 };
    const headers = getHeaders("203.0.113.1");

    assert.deepEqual(await checkRateLimit(headers, name, limit), { ok: true });
    assert.deepEqual(await checkRateLimit(headers, name, limit), { ok: true });

    const rejected = await checkRateLimit(headers, name, limit);
    assert.equal(rejected.ok, false);
    assert.ok(!rejected.ok && rejected.retryAfterSeconds === 1);

    // Other clients have their own counters.
    assert.deepEqual(
      await checkRateLimit(getHeaders("203.0.113.2"), name, limit),
      { ok: true },
    );

    await setTimeout(1100);
    assert.deepEqual(await checkRateLimit(headers, name, limit), { ok: true });
  });

  test("counts a request's cost", async () => {
    const headers = getHeaders("203.0.113.3");
    const limit = { limit: 10, windowMs: 60_000, cost: 8 };

    assert.equal((await checkRateLimit(headers, name, limit)).ok, true);
    assert.equal((await checkRateLimit(headers, name, limit)).ok, false);
  });
});
