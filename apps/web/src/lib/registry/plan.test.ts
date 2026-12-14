import assert from "node:assert/strict";
import { describe, test } from "node:test";

import type { ResolvedGraph } from "@/lib/registry/resolve";

import { createInstallPlan, getImportSpecifiers } from "@/lib/registry/plan";

function createGraph(
  content: string,
  namespace: string | null = null,
): ResolvedGraph {
  return {
    roots: ["item"],
    edges: [],
    registries: [],
    truncated: false,
    nodes: [
      {
        id: "item",
        specifier: "https://example.com/item.json",
        url: "https://example.com/item.json",
        namespace,
        depth: 0,
        style: "",
        error: null,
        item: {
          name: "item",
          type: "registry:lib",
          files: [{ path: "item.ts", type: "registry:lib", content }],
        },
      },
    ],
  };
}

describe("createInstallPlan", () => {
  test("stays fast when a crafted item repeats itself", () => {
    const graph = createGraph("");
    const item = graph.nodes[0]?.item;
    assert.ok(item);
    item.files = Array.from({ length: 30_000 }, () => ({
      path: "a.ts",
      type: "registry:ui" as const,
      content: 'import "./a"',
    }));
    item.dependencies = Array<string>(200_000).fill("a");

    const start = performance.now();
    createInstallPlan(graph);
    assert.ok(performance.now() - start < 3000);
  });
});

describe("createInstallPlan across items", () => {
  test("stays fast when imports compare long paths", () => {
    const graph = createGraph(
      Array.from({ length: 60_000 }, (_, i) => `import"@/${i}/x";`).join(""),
    );
    const [node] = graph.nodes;
    assert.ok(node?.item);
    const folders = "b/".repeat(9000);
    graph.nodes.push({
      ...node,
      id: "other",
      item: {
        ...node.item,
        files: Array.from({ length: 50 }, (_, index) => ({
          path: `${index}/${folders}x.ts`,
          type: "registry:lib" as const,
          content: "",
        })),
      },
    });

    const start = performance.now();
    createInstallPlan(graph);
    assert.ok(performance.now() - start < 3000);
  });
});

describe("getImportSpecifiers", () => {
  test("finds every kind of import", () => {
    assert.deepEqual(
      getImportSpecifiers(`"use client"
import "side-effect"
import * as React from "react"
import {
  A,
  B,
} from '@acme/ui';
import type { C } from "./c"
export { D } from "d"
const lazy = import("lazy")`),
      ["side-effect", "react", "@acme/ui", "./c", "d", "lazy"],
    );
  });

  test("ignores text that only looks like an import", () => {
    assert.deepEqual(
      getImportSpecifiers(
        'const label = "taken from"; say("hi from", "nobody"); Array.from("abc")',
      ),
      [],
    );
  });

  test("stays fast on crafted files", () => {
    const start = performance.now();
    getImportSpecifiers("import ".repeat(140_000));
    assert.ok(performance.now() - start < 1000);
  });
});

describe("createInstallPlan", () => {
  test("survives a fetch call with an invalid URL", () => {
    const plan = createInstallPlan(
      createGraph('fetch("https://a b/x"); fetch("https://api.acme.com/x")'),
    );
    const finding = plan.findings.find(
      (finding) => finding.title === "Network requests",
    );
    assert.equal(finding?.detail, "Sends requests to api.acme.com.");
  });

  test("only expects @shadcn items to leave out their style's library", () => {
    const getUndeclared = (namespace: string) =>
      createInstallPlan(
        createGraph('import { Dialog } from "radix-ui"', namespace),
      ).findings.filter((finding) => finding.title === "Undeclared dependency")
        .length;

    assert.equal(getUndeclared("@shadcn"), 0);
    assert.equal(getUndeclared("@acme"), 1);
  });
});
