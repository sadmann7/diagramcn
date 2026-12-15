import assert from "node:assert/strict";
import { test } from "node:test";

import { layoutFlowchart } from "./flowchart-layout.ts";
import { parseFlowchart } from "./flowchart-parser.ts";

function layout(source: string) {
  const { flowchart } = parseFlowchart(source);
  assert.ok(flowchart);
  return layoutFlowchart(flowchart);
}

function assertInside(
  result: ReturnType<typeof layoutFlowchart>,
  box: { x: number; y: number; width: number; height: number },
) {
  assert.ok(box.x - box.width / 2 >= 0, "starts left of the canvas");
  assert.ok(box.y - box.height / 2 >= 0, "starts above the canvas");
  assert.ok(box.x + box.width / 2 <= result.width, "ends right of the canvas");
  assert.ok(box.y + box.height / 2 <= result.height, "ends below the canvas");
}

void test("shortens subgraph titles that are wider than their group", () => {
  const result = layout(
    "flowchart TD\n  R --> X & A & Y\n  subgraph s [A very long deployment group title here]\n    A\n  end",
  );
  const box = result.subgraphs.get("s");
  const outside = result.nodes.get("X");
  assert.ok(box && outside);
  assert.match(box.lines[0] ?? "", /…$/);
  assert.ok(
    Math.abs(outside.x - box.x) >= box.width / 2,
    "a node outside the group is drawn inside its box",
  );
});

void test("spreads several self-loops on one node apart", () => {
  const result = layout("flowchart TD\n  A -->|one| A\n  A -->|two| A");
  const first = result.edges.get("A->A");
  const second = result.edges.get("A->A#2");
  assert.ok(first?.label && second?.label && second.points[1]);
  assert.ok(
    first.label.x + first.label.width / 2 < second.points[1].x,
    "the second loop runs through the first label",
  );
});

void test("keeps every node, group and label inside the canvas", () => {
  for (const direction of ["TB", "BT", "LR", "RL"]) {
    const result = layout(`flowchart ${direction}
  A --> A
  subgraph outer [Outer]
    B -->|label| C
    subgraph inner [Inner group title]
      C --> D{Decision}
    end
  end
  D -->|Yes| A
  D -.-> E((End))`);
    for (const box of [
      ...result.nodes.values(),
      ...result.subgraphs.values(),
    ]) {
      assertInside(result, box);
    }
    for (const edge of result.edges.values()) {
      if (edge.label) assertInside(result, edge.label);
      for (const point of edge.points) {
        assert.ok(point.x >= 0 && point.x <= result.width);
        assert.ok(point.y >= 0 && point.y <= result.height);
      }
    }
  }
});
