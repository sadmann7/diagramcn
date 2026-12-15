import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { formatFlowchartError, parseFlowchart } from "./flowchart-parser.ts";

function parse(source: string) {
  const result = parseFlowchart(source);
  if (!result.flowchart) {
    assert.fail(result.errors.map(formatFlowchartError).join("\n"));
  }
  return result.flowchart;
}

function errorsOf(source: string) {
  const result = parseFlowchart(source);
  assert.equal(result.flowchart, null);
  return result.errors.map(formatFlowchartError);
}

void describe("parseFlowchart", () => {
  void test("reads the header direction", () => {
    assert.equal(parse("flowchart TD\n  A").direction, "TB");
    assert.equal(parse("graph LR\n  A").direction, "LR");
    assert.equal(parse("flowchart\n  A").direction, "TB");
    assert.equal(parse("flowchart RL; A --> B").edges.length, 1);
  });

  void test("reads every supported shape", () => {
    const chart = parse(`flowchart TD
  a[Rectangle]
  b(Rounded)
  c([Stadium])
  d[[Subroutine]]
  e[(Database)]
  f((Circle))
  g{Decision}
  h{{Hexagon}}
  i[/Input/]`);
    assert.deepEqual(
      chart.nodes.map((node) => [node.id, node.shape, node.label]),
      [
        ["a", "rectangle", "Rectangle"],
        ["b", "rounded", "Rounded"],
        ["c", "stadium", "Stadium"],
        ["d", "subroutine", "Subroutine"],
        ["e", "cylinder", "Database"],
        ["f", "circle", "Circle"],
        ["g", "diamond", "Decision"],
        ["h", "hexagon", "Hexagon"],
        ["i", "parallelogram", "Input"],
      ],
    );
  });

  void test("reads edge strokes, arrows and labels", () => {
    const chart = parse(`flowchart LR
  A --> B
  B --- C
  C -.-> D
  D -.- E
  E ==> F
  F === G
  G -->|Yes| H
  H -- No --> I
  I -. maybe .-> J
  J == sure ==> K
  K ---|"quoted (ok)"| L`);
    assert.deepEqual(
      chart.edges.map((edge) => [
        edge.source,
        edge.target,
        edge.stroke,
        edge.hasArrow,
        edge.label,
      ]),
      [
        ["A", "B", "solid", true, undefined],
        ["B", "C", "solid", false, undefined],
        ["C", "D", "dotted", true, undefined],
        ["D", "E", "dotted", false, undefined],
        ["E", "F", "thick", true, undefined],
        ["F", "G", "thick", false, undefined],
        ["G", "H", "solid", true, "Yes"],
        ["H", "I", "solid", true, "No"],
        ["I", "J", "dotted", true, "maybe"],
        ["J", "K", "thick", true, "sure"],
        ["K", "L", "solid", false, "quoted (ok)"],
      ],
    );
  });

  void test("expands chains and ampersands", () => {
    const chart = parse("flowchart TD\n  A & B --> C --> D & E");
    assert.deepEqual(
      chart.edges.map((edge) => edge.id),
      ["A->C", "B->C", "C->D", "C->E"],
    );
  });

  void test("gives repeated edges unique ids", () => {
    const chart = parse("flowchart TD\n  A --> B\n  A --> B");
    assert.deepEqual(
      chart.edges.map((edge) => edge.id),
      ["A->B", "A->B#2"],
    );
  });

  void test("keeps the first definition order and later definitions", () => {
    const chart = parse("flowchart TD\n  A --> B\n  B{Ready?}\n  A[Start]");
    assert.deepEqual(
      chart.nodes.map((node) => [node.id, node.label, node.shape]),
      [
        ["A", "Start", "rectangle"],
        ["B", "Ready?", "diamond"],
      ],
    );
  });

  void test("reads quoted labels, line breaks and accessibility statements", () => {
    const chart = parse(`flowchart TD
  accTitle: Deploy pipeline
  accDescr {
    How a commit
    reaches production.
  }
  A["Build (CI)"] --> B[Tests<br/>pass]`);
    assert.equal(chart.title, "Deploy pipeline");
    assert.equal(chart.description, "How a commit reaches production.");
    assert.equal(chart.nodes[0]?.label, "Build (CI)");
    assert.equal(chart.nodes[1]?.label, "Tests\npass");
  });

  void test("assigns nodes to the innermost subgraph", () => {
    const chart = parse(`flowchart TB
  A --> B
  subgraph ci [Continuous integration]
    B --> C
    subgraph checks
      C --> D
    end
  end`);
    assert.deepEqual(
      chart.subgraphs.map((subgraph) => [
        subgraph.id,
        subgraph.label,
        subgraph.parent,
      ]),
      [
        ["ci", "Continuous integration", undefined],
        ["checks", "checks", "ci"],
      ],
    );
    assert.deepEqual(
      chart.nodes.map((node) => [node.id, node.subgraph]),
      [
        ["A", undefined],
        ["B", "ci"],
        ["C", "checks"],
        ["D", "checks"],
      ],
    );
  });

  void test("ignores comments", () => {
    const chart = parse("%% leading\nflowchart TD\n  %% note\n  A --> B");
    assert.equal(chart.nodes.length, 2);
  });
});

void describe("parseFlowchart errors", () => {
  const cases: [string, string, string][] = [
    ["a missing header", "A --> B", "1:1 Expected `flowchart` or `graph`"],
    ["another diagram type", "sequenceDiagram\n  A->>B: hi", "1:1 Expected"],
    ["an unknown direction", "flowchart UP\n  A", "1:11 Unknown direction"],
    ["an empty chart", "flowchart TD", "1:1 The flowchart has no nodes"],
    ["circle arrowheads", "flowchart TD\n  A --o B", "2:7 Circle and cross"],
    ["cross arrowheads", "flowchart TD\n  A --x B", "2:7 Circle and cross"],
    ["bidirectional edges", "flowchart TD\n  A <--> B", "2:5 Bidirectional"],
    ["long edges", "flowchart TD\n  A ---> B", "2:5 Use `-->` or `---`"],
    ["long dotted edges", "flowchart TD\n  A -..-> B", "2:5 Longer dotted"],
    ["invisible links", "flowchart TD\n  A ~~~ B", "2:3 Invisible links"],
    ["unknown edges", "flowchart TD\n  A -> B", "2:5 Expected an edge"],
    ["a missing target", "flowchart TD\n  A -->", "2:8 Expected a target"],
    [
      "an unclosed shape",
      "flowchart TD\n  A[Build",
      "2:4 `[` for `A` is never closed",
    ],
    [
      "brackets without quotes",
      "flowchart TD\n  A[Build (CI)]",
      "2:11 `(` in a label needs quotes",
    ],
    [
      "class statements",
      "flowchart TD\n  A\n  classDef red fill:red",
      "3:3 `classDef` statements are unsupported",
    ],
    [
      "style statements",
      "flowchart TD\n  A\n  style A fill:red",
      "3:3 `style` statements",
    ],
    [
      "click statements",
      "flowchart TD\n  A\n  click A href",
      "3:3 `click` statements",
    ],
    ["class shorthand", "flowchart TD\n  A:::red", "2:4 Class shorthand"],
    [
      "shape attributes",
      "flowchart TD\n  A@{ shape: rect }",
      "2:4 Shape attributes",
    ],
    ["edge ids", "flowchart TD\n  A e1@--> B", "2:5 Edge ids"],
    ["double circles", "flowchart TD\n  A(((Stop)))", "2:4 Double circle"],
    ["asymmetric shapes", "flowchart TD\n  A>Flag]", "2:4 Asymmetric"],
    ["trapezoids", "flowchart TD\n  A[\\Manual\\]", "2:4 Trapezoid"],
    ["reserved ids", "flowchart TD\n  end --> A", "2:3 `end` without an open"],
    [
      "reserved ids in edges",
      "flowchart TD\n  A --> end",
      "2:9 `end` is a reserved word",
    ],
    [
      "subgraph direction",
      "flowchart TD\n  subgraph S\n    direction LR\n    A\n  end",
      "3:5 `direction` inside subgraphs",
    ],
    [
      "unclosed subgraphs",
      "flowchart TD\n  subgraph S\n    A",
      "2:3 Subgraph `S` is missing its `end`",
    ],
    [
      "empty subgraphs",
      "flowchart TD\n  A\n  subgraph S\n  end",
      "3:3 Subgraph `S` is empty",
    ],
    [
      "edges to subgraphs",
      "flowchart TD\n  subgraph S\n    A\n  end\n  B --> S",
      "5:9 `S` is a subgraph id",
    ],
    [
      "conflicting definitions",
      "flowchart TD\n  A[Build]\n  A[Test]",
      "3:3 Node `A` is already defined at 2:3",
    ],
    ["HTML labels", "flowchart TD\n  A[<b>Bold</b>]", "2:5 HTML in labels"],
    [
      "markdown strings",
      'flowchart TD\n  A["`**bold**`"]',
      "2:6 Markdown strings",
    ],
    [
      "entity codes",
      "flowchart TD\n  A[Say #quot;hi#quot;]",
      "2:9 Entity codes",
    ],
    ["directives", "%%{init: {}}%%\nflowchart TD\n  A", "1:1 Directives"],
    ["frontmatter", "---\ntitle: x\n---\nflowchart TD\n  A", "1:1 Frontmatter"],
    [
      "inline comments",
      "flowchart TD\n  A --> B %% note",
      "2:11 Comments `%%`",
    ],
    [
      "unclosed edge labels",
      "flowchart TD\n  A -- Yes B",
      "2:5 Edge label is never closed",
    ],
    ["dotted cross heads", "flowchart TD\n  A -.-xB", "2:8 Circle and cross"],
    [
      "labeled cross heads",
      "flowchart TD\n  A -- lbl ---xB",
      "2:15 Circle and cross",
    ],
    [
      "thick labeled circle heads",
      "flowchart TD\n  A == lbl ===oB",
      "2:15 Circle and cross",
    ],
    [
      "dotted label cross heads",
      "flowchart TD\n  A -. lbl .-xB",
      "2:14 Circle and cross",
    ],
    [
      "long dotted label closes",
      "flowchart TD\n  A -. text ..-> B",
      "2:13 Longer dotted",
    ],
    ["ellipse nodes", "flowchart TD\n  A(-text-)", "2:4 Ellipse nodes"],
    [
      "text after a one-line accDescr block",
      "flowchart TD\n  accDescr { hello } junk\n  A",
      "2:22 Expected the end of the line",
    ],
    [
      "subgraph titles with spaces",
      "flowchart TD\n  subgraph Build stage\n    A\n  end",
      "2:18 Subgraph titles with spaces",
    ],
  ];

  for (const [name, source, expected] of cases) {
    void test(`reports ${name}`, () => {
      const errors = errorsOf(source);
      assert.ok(
        errors.some((error) => error.startsWith(expected)),
        `Expected an error starting with "${expected}", got:\n${errors.join("\n")}`,
      );
    });
  }

  void test("reports one error per line and keeps going", () => {
    const errors = errorsOf("flowchart TD\n  A --o B\n  C --> D\n  E <--> F");
    assert.deepEqual(
      errors.map((error) => error.split(" ")[0]),
      ["2:7", "4:5"],
    );
  });
});
