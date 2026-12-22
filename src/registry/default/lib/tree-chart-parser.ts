import {
  type Flowchart,
  type FlowchartNode,
  type FlowchartNodeShape,
  parseFlowchart,
} from "@/registry/default/lib/flowchart-parser";

export type TreeChartDirection = "TB" | "LR";

export interface TreeChartNode {
  id: string;
  /** The node's text, with a line break for each `<br>`. */
  label: string;
  /** The parent's id, or `undefined` for a root. */
  parent?: string;
  children: string[];
  /** The node's depth, counted from 1 at the roots. */
  level: number;
  line: number;
  column: number;
}

export interface TreeChart {
  direction: TreeChartDirection;
  title?: string;
  description?: string;
  roots: string[];
  /** Every node, each parent before its children. */
  nodes: Map<string, TreeChartNode>;
}

export interface TreeChartError {
  line: number;
  column: number;
  message: string;
}

export type TreeChartParseResult =
  | { tree: TreeChart; errors: [] }
  | { tree: null; errors: TreeChartError[] };

interface ParentLink {
  id: string;
  line: number;
}

const MAX_ERRORS = 20;

const SHAPE_OPENERS: Partial<Record<FlowchartNodeShape, string>> = {
  subroutine: "[[",
  cylinder: "[(",
  circle: "((",
  diamond: "{",
  hexagon: "{{",
  parallelogram: "[/",
};

/**
 * Parses a Mermaid flowchart whose arrows form a tree, and reports every problem with its line and column.
 */
export function parseTreeChart(source: string): TreeChartParseResult {
  const { flowchart, errors: syntaxErrors } = parseFlowchart(source);
  if (!flowchart) return { tree: null, errors: syntaxErrors };

  const errors: TreeChartError[] = [];
  const direction = readDirection(flowchart, source, errors);

  for (const subgraph of flowchart.subgraphs) {
    errors.push({
      line: subgraph.line,
      column: subgraph.column,
      message: `Subgraphs are unsupported in a tree. Make \`${subgraph.id}\` a node with arrows to its members.`,
    });
  }

  for (const node of flowchart.nodes) {
    const opener = SHAPE_OPENERS[node.shape];
    if (!opener) continue;
    errors.push({
      ...findShape(source, node, opener),
      message: `Tree nodes have no shapes. Write \`${node.id}["text"]\` instead of \`${node.id}${opener}\`.`,
    });
  }

  const parents = linkParents(flowchart, errors);

  if (errors.length > 0) {
    errors.sort((a, b) => a.line - b.line || a.column - b.column);
    return { tree: null, errors: errors.slice(0, MAX_ERRORS) };
  }

  return {
    tree: {
      direction,
      title: flowchart.title,
      description: flowchart.description,
      ...orderNodes(flowchart, parents),
    },
    errors: [],
  };
}

/**
 * Formats a parse error as `line:column message`, the way compilers do.
 */
export function formatTreeChartError(error: TreeChartError) {
  return `${error.line}:${error.column} ${error.message}`;
}

function readDirection(
  flowchart: Flowchart,
  source: string,
  errors: TreeChartError[],
): TreeChartDirection {
  const { direction } = flowchart;
  if (direction === "TB" || direction === "LR") return direction;

  const lines = source.split(/\r?\n/);
  const index = lines.findIndex((line) => /^\s*(flowchart|graph)\b/.test(line));
  const fix =
    direction === "BT"
      ? "Use `TD`, with the root at the top."
      : "Use `LR`, which starts from the right on a right-to-left page.";
  errors.push({
    line: index + 1,
    column: (lines[index]?.indexOf(direction) ?? 0) + 1,
    message: `\`${direction}\` trees are unsupported. ${fix}`,
  });
  return "TB";
}

function linkParents(flowchart: Flowchart, errors: TreeChartError[]) {
  const taken = new Set(flowchart.nodes.map((node) => node.id));
  const parents = new Map<string, ParentLink>();

  for (const edge of flowchart.edges) {
    const { source, target, line, column } = edge;
    const report = (message: string) => errors.push({ line, column, message });

    if (edge.label) {
      report(
        `Tree lines have no labels. Move “${edge.label.replace(/\n/g, " ")}” into the text of \`${target}\`.`,
      );
    }
    if (edge.stroke !== "solid") {
      report(
        `Tree lines are all solid. Use \`-->\` from \`${source}\` to \`${target}\`.`,
      );
    }

    const existing = parents.get(target);
    const isLoop = isAbove(target, source, parents);
    if (source === target) {
      report(
        `\`${source}\` points at itself. Remove this arrow; a tree has no loops.`,
      );
    } else if (isLoop) {
      report(
        `\`${target}\` is already above \`${source}\`, so this arrow makes a loop. Remove it, or point \`${source}\` at another node.`,
      );
    } else if (existing?.id === source) {
      report(
        `\`${source}\` already points at \`${target}\` on line ${existing.line}. Remove one of the two arrows.`,
      );
    } else if (existing) {
      const copy = unusedId(target, taken);
      taken.add(copy);
      report(
        `\`${target}\` already has a parent, \`${existing.id}\` on line ${existing.line}, and a tree node has one. Remove one of the two arrows, or repeat the node under a new id, like \`${copy}\`.`,
      );
    } else {
      parents.set(target, { id: source, line });
    }
  }

  return parents;
}

function isAbove(
  id: string,
  descendant: string,
  parents: Map<string, ParentLink>,
) {
  let current = parents.get(descendant);
  while (current) {
    if (current.id === id) return true;
    current = parents.get(current.id);
  }
  return false;
}

function unusedId(id: string, taken: Set<string>) {
  let count = 2;
  while (taken.has(`${id}${count}`)) count += 1;
  return `${id}${count}`;
}

function orderNodes(
  flowchart: Flowchart,
  parents: Map<string, ParentLink>,
): Pick<TreeChart, "roots" | "nodes"> {
  const definitions = new Map(flowchart.nodes.map((node) => [node.id, node]));
  const children = new Map<string, string[]>();
  for (const [id, parent] of parents) {
    const siblings = children.get(parent.id);
    if (siblings) siblings.push(id);
    else children.set(parent.id, [id]);
  }

  const roots = flowchart.nodes
    .filter((node) => !parents.has(node.id))
    .map((node) => node.id);
  const nodes = new Map<string, TreeChartNode>();
  const stack: string[] = [];
  pushReversed(stack, roots);
  while (stack.length > 0) {
    const id = stack.pop();
    const definition = id === undefined ? undefined : definitions.get(id);
    if (id === undefined || !definition) break;
    const parent = parents.get(id)?.id;
    const nodeChildren = children.get(id) ?? [];
    nodes.set(id, {
      id,
      label: definition.label,
      parent,
      children: nodeChildren,
      level: (parent === undefined ? 0 : (nodes.get(parent)?.level ?? 0)) + 1,
      line: definition.line,
      column: definition.column,
    });
    pushReversed(stack, nodeChildren);
  }

  return { roots, nodes };
}

function pushReversed(stack: string[], ids: string[]) {
  for (let index = ids.length - 1; index >= 0; index--) {
    stack.push(ids[index] ?? "");
  }
}

// A node's own position is its first mention, which can come before its shape.
function findShape(source: string, node: FlowchartNode, opener: string) {
  const lines = source.split(/\r?\n/);
  const text = `${node.id}${opener}`;
  for (let index = node.line - 1; index < lines.length; index++) {
    if (lines[index]?.trimStart().startsWith("%%")) continue;
    const line = (lines[index] ?? "").replace(/"[^"]*"/g, (quoted) =>
      " ".repeat(quoted.length),
    );
    let at = line.indexOf(text);
    while (at !== -1) {
      if (!/[\p{L}\p{N}_]$/u.test(line.slice(0, at))) {
        return { line: index + 1, column: at + 1 };
      }
      at = line.indexOf(text, at + 1);
    }
  }
  return { line: node.line, column: node.column };
}
