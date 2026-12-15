import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { fetchRegistryJson } from "@/lib/registry-fetch";

void describe("fetchRegistryJson", () => {
  void test("refuses private and loopback addresses", async () => {
    for (const url of [
      "https://127.0.0.1/a.json",
      "https://2130706433/a.json",
      "https://[::1]/a.json",
      "https://[::ffff:127.0.0.1]/a.json",
      "https://[::ffff:a9fe:a9fe]/a.json",
      "https://169.254.169.254/a.json",
      "https://localhost/a.json",
    ]) {
      await assert.rejects(fetchRegistryJson(url), /public address/, url);
    }
  });

  void test("refuses addresses that translate to private ones", async () => {
    for (const url of [
      "https://[64:ff9b::a9fe:a9fe]/a.json",
      "https://[64:ff9b:1::7f00:1]/a.json",
      "https://[2002:a9fe:a9fe::]/a.json",
      "https://192.0.0.170/a.json",
      "https://198.18.0.1/a.json",
    ]) {
      await assert.rejects(fetchRegistryJson(url), /public address/, url);
    }
  });

  void test("refuses other protocols and credentials", async () => {
    await assert.rejects(
      fetchRegistryJson("http://example.com/a.json"),
      /https/,
    );
    await assert.rejects(
      fetchRegistryJson("https://user:pass@example.com/a.json"),
      /credentials/,
    );
  });
});
