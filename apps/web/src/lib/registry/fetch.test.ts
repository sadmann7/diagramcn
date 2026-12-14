import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { fetchPublicJson, getIsPrivateAddress } from "@/lib/registry/fetch";

describe("getIsPrivateAddress", () => {
  test("rejects addresses that aren't on the public internet", () => {
    for (const address of [
      "10.1.2.3",
      "127.0.0.1",
      "169.254.169.254",
      "192.168.1.1",
      "198.18.0.1",
      "::1",
      "::ffff:127.0.0.1",
      "::ffff:7f00:1",
      "::ffff:a9fe:a9fe",
      "64:ff9b::a9fe:a9fe",
      "fd00::1",
      "fe80::1",
      "febf::1",
    ]) {
      assert.equal(getIsPrivateAddress(address), true, address);
    }
  });

  test("accepts public addresses", () => {
    for (const address of ["76.76.21.21", "2606:4700:4700::1111"]) {
      assert.equal(getIsPrivateAddress(address), false, address);
    }
  });
});

describe("fetchPublicJson", () => {
  test("refuses private hosts, other protocols and credentials", async () => {
    for (const url of [
      "https://127.0.0.1/a.json",
      "https://[::ffff:127.0.0.1]/a.json",
      "https://2130706433/a.json",
      "https://localhost/a.json",
    ]) {
      await assert.rejects(fetchPublicJson(url), /not allowed/, url);
    }
    await assert.rejects(
      fetchPublicJson("http://example.com/a.json"),
      /Unsupported protocol/,
    );
    await assert.rejects(
      fetchPublicJson("https://user:pass@example.com/a.json"),
      /credentials/,
    );
  });
});
