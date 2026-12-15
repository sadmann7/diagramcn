import assert from "node:assert/strict";
import dns from "node:dns";
import { createServer, type AddressInfo } from "node:net";
import { afterEach, describe, mock, test } from "node:test";
import { Dispatcher, MockAgent } from "undici";

import { createRegistryAgent, fetchRegistryJson } from "@/lib/registry-fetch";

function redirectFrom(origin: string, location: string) {
  const registry = new MockAgent();
  registry.disableNetConnect();
  registry
    .get(origin)
    .intercept({ path: "/a.json" })
    .reply(302, "", { headers: { location } });
  const agent = createRegistryAgent();

  return new (class extends Dispatcher {
    dispatch(
      options: Dispatcher.DispatchOptions,
      handler: Dispatcher.DispatchHandler,
    ) {
      return String(options.origin) === origin
        ? registry.dispatch(options, handler)
        : agent.dispatch(options, handler);
    }

    async close() {
      await Promise.all([registry.close(), agent.close()]);
    }
  })();
}

async function listenForConnections() {
  const server = createServer((socket) => {
    server.emit("accepted");
    socket.destroy();
  });
  let connections = 0;
  server.on("accepted", () => connections++);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));

  return {
    port: (server.address() as AddressInfo).port,
    connections: () => connections,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

function resolveCheckThenConnect(checked: string, connected: string) {
  mock.method(dns.promises, "lookup", async () => [
    { address: checked, family: 4 },
  ]);
  mock.method(
    dns,
    "lookup",
    (
      _hostname: string,
      options: dns.LookupOptions,
      callback: (...args: unknown[]) => void,
    ) => {
      if (options.all) {
        callback(null, [{ address: connected, family: 4 }]);
      } else {
        callback(null, connected, 4);
      }
    },
  );
}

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

  afterEach(() => mock.restoreAll());

  void test("refuses a host that resolves private when connecting", async () => {
    const server = await listenForConnections();
    resolveCheckThenConnect("93.184.215.14", "127.0.0.1");

    try {
      await assert.rejects(
        fetchRegistryJson(`https://rebind.test:${server.port}/a.json`),
        /public address/,
      );
      assert.equal(server.connections(), 0);
    } finally {
      await server.close();
    }
  });

  void test("refuses a redirect to a host that resolves private", async () => {
    const server = await listenForConnections();
    resolveCheckThenConnect("93.184.215.14", "127.0.0.1");
    const dispatcher = redirectFrom(
      "https://registry.test",
      `https://internal.test:${server.port}/a.json`,
    );

    try {
      await assert.rejects(
        fetchRegistryJson("https://registry.test/a.json", dispatcher),
        /public address/,
      );
      assert.equal(server.connections(), 0);
    } finally {
      await server.close();
      await dispatcher.close();
    }
  });

  void test("refuses a redirect to a private address", async () => {
    const dispatcher = redirectFrom(
      "https://registry.test",
      "https://169.254.169.254/latest/meta-data",
    );

    await assert.rejects(
      fetchRegistryJson("https://registry.test/a.json", dispatcher),
      /public address/,
    );
    await dispatcher.close();
  });

  void test("reports hosts that don't resolve", async () => {
    for (const code of ["ENOTFOUND", "EAI_AGAIN", "ENODATA"]) {
      mock.method(
        dns,
        "lookup",
        (
          _hostname: string,
          _options: dns.LookupOptions,
          callback: (error: Error) => void,
        ) => callback(Object.assign(new Error(code), { code })),
      );
      await assert.rejects(
        fetchRegistryJson("https://missing.test/a.json"),
        { status: 400, message: "Couldn't resolve missing.test" },
        code,
      );
      mock.restoreAll();
    }
  });

  void test("refuses responses over 1 MB", async () => {
    const body = JSON.stringify({
      name: "a",
      padding: "x".repeat(1024 * 1024),
    });
    const agent = new MockAgent();
    agent.disableNetConnect();
    const registry = agent.get("https://registry.test");
    registry.intercept({ path: "/declared.json" }).reply(200, body, {
      headers: { "content-length": String(body.length) },
    });
    registry.intercept({ path: "/streamed.json" }).reply(200, body);

    for (const path of ["/declared.json", "/streamed.json"]) {
      await assert.rejects(
        fetchRegistryJson(`https://registry.test${path}`, agent),
        /too large/,
        path,
      );
    }
    await agent.close();
  });

  void test("reads a public registry item", async () => {
    const agent = new MockAgent();
    agent.disableNetConnect();
    agent
      .get("https://registry.test")
      .intercept({ path: "/a.json" })
      .reply(200, { name: "a", type: "registry:ui" });

    assert.deepEqual(
      await fetchRegistryJson("https://registry.test/a.json", agent),
      { name: "a", type: "registry:ui" },
    );
    await agent.close();
  });
});
