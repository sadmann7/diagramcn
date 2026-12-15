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

void test("keeps long subgraph titles inside their box and the canvas", () => {
  const result = layout(
    "flowchart TD\n  subgraph s [Deployment to the production cluster]\n    A\n  end",
  );
  const box = result.subgraphs.get("s");
  assert.ok(box);
  assert.ok(box.width >= 200, `box is ${box.width}px wide`);
  assertInside(result, box);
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
