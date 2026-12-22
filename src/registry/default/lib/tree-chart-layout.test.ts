import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  getVisibleNodes,
  layoutTreeChart,
  measureTreeChartText,
} from "./tree-chart-layout.ts";
import { type TreeChartNode, parseTreeChart } from "./tree-chart-parser.ts";

function layout(
  source: string,
  isExpanded: (node: TreeChartNode) => boolean = () => true,
) {
  const { tree } = parseTreeChart(source);
  assert.ok(tree);
  const visible = getVisibleNodes(tree, isExpanded);
  return {
    tree,
    ...layoutTreeChart(tree, visible, (node) => ({
      width: 40 + ((node.id.length * 37 + node.line * 53) % 160),
      height: 30 + ((node.line * 29) % 50),
    })),
  };
}

function randomTree(count: number, seed: number, direction: string) {
  let state = seed;
  function random() {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  }
  const lines = [`flowchart ${direction}`, "  n0"];
  for (let index = 1; index < count; index++) {
    if (random() < 0.02) lines.push(`  n${index}`);
    else lines.push(`  n${Math.floor(random() * index)} --> n${index}`);
  }
  return lines.join("\n");
}

function assertNoOverlaps({ boxes, width, height }: ReturnType<typeof layout>) {
  const all = [...boxes.entries()];
  for (const [id, box] of all) {
    assert.ok(box.x >= 0 && box.y >= 0, `${id} starts inside the canvas`);
    assert.ok(box.x + box.width <= width, `${id} ends inside the width`);
    assert.ok(box.y + box.height <= height, `${id} ends inside the height`);
    for (const [otherId, other] of all) {
      if (id >= otherId) continue;
      const isApart =
        box.x + box.width <= other.x ||
        other.x + other.width <= box.x ||
        box.y + box.height <= other.y ||
        other.y + other.height <= box.y;
      assert.ok(isApart, `${id} overlaps ${otherId}`);
    }
  }
}

void describe("layoutTreeChart", () => {
  void test("never overlaps nodes or leaves the canvas", () => {
    for (const direction of ["TD", "LR"]) {
      for (let seed = 1; seed <= 20; seed++) {
        assertNoOverlaps(layout(randomTree(60, seed, direction)));
      }
      assertNoOverlaps(layout(randomTree(500, 7, direction)));
    }
  });

  void test("centers a parent over its first and last child", () => {
    const { boxes } = layout("flowchart TD\n  a --> b & c & d\n  b --> e & f");
    const center = (id: string) => {
      const box = boxes.get(id);
      assert.ok(box);
      return box.x + box.width / 2;
    };
    assert.ok(Math.abs(center("a") - (center("b") + center("d")) / 2) <= 1);
  });

  void test("keeps siblings in source order", () => {
    const { boxes } = layout("flowchart TD\n  a --> c & b & d");
    const [c, b, d] = ["c", "b", "d"].map((id) => boxes.get(id)?.x ?? 0);
    assert.ok(c! < b! && b! < d!);
  });

  void test("leaves out everything under a collapsed node", () => {
    const source = "flowchart TD\n  a --> b --> c --> d\n  a --> e";
    const { boxes } = layout(source, (node) => node.id !== "b");
    assert.deepEqual([...boxes.keys()], ["a", "b", "e"]);
  });
});

void describe("measureTreeChartText", () => {
  void test("breaks words that are wider than the line", () => {
    const word = "x".repeat(100);
    const { lines, width } = measureTreeChartText(word, 14, 176);
    assert.ok(lines >= 5);
    assert.equal(width, 176);
    assert.equal(measureTreeChartText(`a ${word}`, 14, 176).lines, lines + 1);
  });

  void test("counts line breaks", () => {
    assert.equal(measureTreeChartText("a\nb", 14, 176).lines, 2);
  });
});
