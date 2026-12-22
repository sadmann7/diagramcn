import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { formatTreeChartError, parseTreeChart } from "./tree-chart-parser.ts";

function parse(source: string) {
  const result = parseTreeChart(source);
  if (!result.tree) {
    assert.fail(result.errors.map(formatTreeChartError).join("\n"));
  }
  return result.tree;
}

function errorsOf(source: string) {
  const result = parseTreeChart(source);
  assert.equal(result.tree, null);
  return result.errors.map(formatTreeChartError);
}

void describe("parseTreeChart", () => {
  void test("orders every parent before its children, in source order", () => {
    const tree = parse(`flowchart TD
  a[Root] --> b & c
  c --> d
  b --> e`);
    assert.deepEqual([...tree.nodes.keys()], ["a", "b", "e", "c", "d"]);
    assert.deepEqual(tree.roots, ["a"]);
    assert.deepEqual(tree.nodes.get("a")?.children, ["b", "c"]);
    assert.equal(tree.nodes.get("d")?.parent, "c");
    assert.equal(tree.nodes.get("d")?.level, 3);
  });

  void test("finds the root when children come first", () => {
    const tree = parse("graph LR\n  b --> c\n  a --> b");
    assert.deepEqual([...tree.nodes.keys()], ["a", "b", "c"]);
    assert.equal(tree.direction, "LR");
  });

  void test("reads one node, two roots, plain lines and line breaks", () => {
    assert.equal(parse("flowchart TD\n  a").nodes.size, 1);
    assert.deepEqual(parse("flowchart TD\n  a --> b\n  c --- d").roots, [
      "a",
      "c",
    ]);
    const tree = parse('flowchart TD\n  ada["Ada Lovelace<br/>CEO"]');
    assert.equal(tree.nodes.get("ada")?.label, "Ada Lovelace\nCEO");
  });

  void test("keeps ids that are also object property names", () => {
    const tree = parse("flowchart TD\n  constructor --> __proto__");
    assert.deepEqual([...tree.nodes.keys()], ["constructor", "__proto__"]);
  });

  void test("reads a chain of 5,000 nodes", () => {
    const links = Array.from({ length: 4999 }, (_, i) => `n${i} --> n${i + 1}`);
    const tree = parse(`flowchart TD\n${links.join("\n")}`);
    assert.equal(tree.nodes.get("n4999")?.level, 5000);
  });

  void test("passes flowchart syntax errors through", () => {
    assert.deepEqual(errorsOf("flowchart TD\n  a --> b["), [
      "2:10 `[` for `b` is never closed. Expected `]` on the same line.",
    ]);
  });

  void test("reports a second parent with the line of the first", () => {
    assert.deepEqual(errorsOf("flowchart TD\n  a --> c\n  b --> c\n  c2"), [
      "3:5 `c` already has a parent, `a` on line 2, and a tree node has one. Remove one of the two arrows, or repeat the node under a new id, like `c3`.",
    ]);
  });

  void test("suggests a different new id for each extra parent", () => {
    const [first, second] = errorsOf("flowchart TD\n  a & b & d --> c");
    assert.match(first ?? "", /new id, like `c2`/);
    assert.match(second ?? "", /new id, like `c3`/);
  });

  void test("reports loops where they close", () => {
    assert.deepEqual(errorsOf("flowchart TD\n  a --> b --> c\n  c --> a"), [
      "3:5 `a` is already above `c`, so this arrow makes a loop. Remove it, or point `c` at another node.",
    ]);
    assert.match(
      errorsOf("flowchart TD\n  root --> a --> b --> a").join(),
      /^2:20 `a` is already above `b`/,
    );
    assert.deepEqual(errorsOf("flowchart TD\n  a --> a"), [
      "2:5 `a` points at itself. Remove this arrow; a tree has no loops.",
    ]);
  });

  void test("reports repeated arrows", () => {
    assert.deepEqual(errorsOf("flowchart TD\n  a --> b\n  a --> b"), [
      "3:5 `a` already points at `b` on line 2. Remove one of the two arrows.",
    ]);
  });

  void test("reports what a tree can't draw, in line order", () => {
    assert.deepEqual(
      errorsOf(`flowchart BT
  a -->|Yes| b
  b -.-> c
  subgraph team [Team]
    c --> d
  end
  d2["d{ quoted"] --> e
  %% d{ comment
  d{Decision}`),
      [
        "1:11 `BT` trees are unsupported. Use `TD`, with the root at the top.",
        "2:5 Tree lines have no labels. Move “Yes” into the text of `b`.",
        "3:5 Tree lines are all solid. Use `-->` from `b` to `c`.",
        "4:3 Subgraphs are unsupported in a tree. Make `team` a node with arrows to its members.",
        '9:3 Tree nodes have no shapes. Write `d["text"]` instead of `d{`.',
      ],
    );
  });

  void test("stops at 20 errors", () => {
    const loops = Array.from({ length: 30 }, (_, i) => `n${i} --> n${i}`);
    assert.equal(errorsOf(`flowchart TD\n${loops.join("\n")}`).length, 20);
  });
});
