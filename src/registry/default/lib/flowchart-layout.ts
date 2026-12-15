import { graphlib, layout } from "@dagrejs/dagre";

import type {
  Flowchart,
  FlowchartNodeShape,
} from "@/registry/default/lib/flowchart-parser";

export interface FlowchartPoint {
  x: number;
  y: number;
}

export interface FlowchartBox extends FlowchartPoint {
  width: number;
  height: number;
}

export interface FlowchartNodeLayout extends FlowchartBox {
  lines: string[];
}

export interface FlowchartEdgeLayout {
  points: FlowchartPoint[];
  label?: FlowchartBox & { lines: string[] };
}

export interface FlowchartSubgraphLayout extends FlowchartBox {
  lines: string[];
}

export interface FlowchartLayout {
  width: number;
  height: number;
  nodes: Map<string, FlowchartNodeLayout>;
  edges: Map<string, FlowchartEdgeLayout>;
  subgraphs: Map<string, FlowchartSubgraphLayout>;
}

export const FLOWCHART_NODE_FONT_SIZE = 14;
export const FLOWCHART_NODE_LINE_HEIGHT = 20;
export const FLOWCHART_EDGE_FONT_SIZE = 12;
export const FLOWCHART_EDGE_LINE_HEIGHT = 16;

const MAX_LINE_CHARS = 24;
const SUBGRAPH_LABEL_HEIGHT = 24;
const MARGIN = 12;

/**
 * Lays out a parsed flowchart with dagre, with every box centered on its x and y.
 */
export function layoutFlowchart(flowchart: Flowchart): FlowchartLayout {
  const graph = new graphlib.Graph({ compound: true, multigraph: true });
  const isVertical =
    flowchart.direction === "TB" || flowchart.direction === "BT";

  graph.setGraph({
    rankdir: flowchart.direction,
    nodesep: isVertical ? 32 : 24,
    ranksep: 44,
    edgesep: 16,
    marginx: 12,
    marginy: 12,
  });
  graph.setDefaultEdgeLabel(() => ({}));

  for (const subgraph of flowchart.subgraphs) {
    graph.setNode(subgraph.id, {});
    if (subgraph.parent) graph.setParent(subgraph.id, subgraph.parent);
  }

  const nodeLines = new Map<string, string[]>();
  for (const node of flowchart.nodes) {
    const lines = wrapText(node.label);
    nodeLines.set(node.id, lines);
    graph.setNode(node.id, measureNode(node.shape, lines));
    if (node.subgraph) graph.setParent(node.id, node.subgraph);
  }

  const edgeLines = new Map<string, string[]>();
  for (const edge of flowchart.edges) {
    const lines = edge.label ? wrapText(edge.label) : [];
    edgeLines.set(edge.id, lines);
    graph.setEdge(
      edge.source,
      edge.target,
      lines.length > 0
        ? {
            width: measureLines(lines, FLOWCHART_EDGE_FONT_SIZE) + 12,
            height: lines.length * FLOWCHART_EDGE_LINE_HEIGHT + 4,
            labelpos: "c",
          }
        : {},
      edge.id,
    );
  }

  layout(graph);

  const nodes = new Map<string, FlowchartNodeLayout>();
  for (const node of flowchart.nodes) {
    const box = graph.node(node.id);
    nodes.set(node.id, {
      x: box.x,
      y: box.y,
      width: box.width,
      height: box.height,
      lines: nodeLines.get(node.id) ?? [],
    });
  }

  const subgraphs = new Map<string, FlowchartSubgraphLayout>();
  for (const subgraph of flowchart.subgraphs) {
    const box = graph.node(subgraph.id);
    subgraphs.set(subgraph.id, {
      x: box.x,
      y: box.y - SUBGRAPH_LABEL_HEIGHT / 2,
      width: box.width,
      height: box.height + SUBGRAPH_LABEL_HEIGHT,
      lines: [
        truncateText(
          subgraph.label.replace(/\n/g, " "),
          box.width - 20,
          FLOWCHART_EDGE_FONT_SIZE,
        ),
      ],
    });
  }

  const shapes = new Map(flowchart.nodes.map((node) => [node.id, node.shape]));
  const edges = new Map<string, FlowchartEdgeLayout>();
  const loopReach = new Map<string, number>();
  for (const edge of flowchart.edges) {
    const data = graph.edge({ v: edge.source, w: edge.target, name: edge.id });
    const source = nodes.get(edge.source);
    const target = nodes.get(edge.target);
    const lines = edgeLines.get(edge.id) ?? [];

    if (source && edge.source === edge.target) {
      const width = data.width ?? 0;
      const height = data.height ?? 0;
      const reach = loopReach.get(edge.source) ?? 28;
      loopReach.set(
        edge.source,
        reach + 20 + (lines.length > 0 ? (isVertical ? width : height) + 8 : 0),
      );
      const loop = getSelfLoop(
        source,
        shapes.get(edge.source),
        isVertical,
        reach,
      );
      edges.set(edge.id, {
        points: loop.points,
        label:
          lines.length > 0
            ? {
                x: loop.end.x + (isVertical ? width / 2 + 4 : 0),
                y: loop.end.y + (isVertical ? 0 : height / 2 + 4),
                width,
                height,
                lines,
              }
            : undefined,
      });
      continue;
    }

    const points = (data.points ?? []).map((point: FlowchartPoint) => ({
      x: point.x,
      y: point.y,
    }));
    if (source && target && points.length >= 2) {
      points[0] = clipToShape(
        source,
        shapes.get(edge.source),
        points[1] ?? points[0]!,
        points[0]!,
      );
      const last = points.length - 1;
      points[last] = clipToShape(
        target,
        shapes.get(edge.target),
        points[last - 1] ?? points[last]!,
        points[last]!,
      );
    }
    edges.set(edge.id, {
      points,
      label:
        lines.length > 0 && data.x !== undefined && data.y !== undefined
          ? {
              x: data.x,
              y: data.y,
              width: data.width ?? 0,
              height: data.height ?? 0,
              lines,
            }
          : undefined,
    });
  }

  const boxes = [
    ...nodes.values(),
    ...subgraphs.values(),
    ...[...edges.values()].flatMap((edge) => (edge.label ? [edge.label] : [])),
  ];
  const points = [...edges.values()].flatMap((edge) => edge.points);
  const left = Math.min(
    ...boxes.map((box) => box.x - box.width / 2),
    ...points.map((point) => point.x),
  );
  const top = Math.min(
    ...boxes.map((box) => box.y - box.height / 2),
    ...points.map((point) => point.y),
  );
  const right = Math.max(
    ...boxes.map((box) => box.x + box.width / 2),
    ...points.map((point) => point.x),
  );
  const bottom = Math.max(
    ...boxes.map((box) => box.y + box.height / 2),
    ...points.map((point) => point.y),
  );
  const dx = MARGIN - left;
  const dy = MARGIN - top;
  for (const item of [...boxes, ...points]) {
    item.x += dx;
    item.y += dy;
  }
  const width = Math.ceil(right - left + MARGIN * 2);
  const height = Math.ceil(bottom - top + MARGIN * 2);

  return { width, height, nodes, edges, subgraphs };
}

/**
 * Returns an SVG path for a node shape centered on the origin.
 */
export function getShapePath(
  shape: FlowchartNodeShape,
  width: number,
  height: number,
) {
  const w = width / 2;
  const h = height / 2;

  switch (shape) {
    case "rectangle":
      return roundedRect(w, h, 4);
    case "rounded":
      return roundedRect(w, h, Math.min(12, h));
    case "stadium":
      return roundedRect(w, h, h);
    case "subroutine":
      return `${roundedRect(w, h, 2)} M ${-w + 8} ${-h} V ${h} M ${w - 8} ${-h} V ${h}`;
    case "cylinder": {
      const ry = 7;
      return `M ${-w} ${-h + ry} A ${w} ${ry} 0 0 1 ${w} ${-h + ry} A ${w} ${ry} 0 0 1 ${-w} ${-h + ry} V ${h - ry} A ${w} ${ry} 0 0 0 ${w} ${h - ry} V ${-h + ry}`;
    }
    case "circle":
      return `M ${-w} 0 A ${w} ${h} 0 1 0 ${w} 0 A ${w} ${h} 0 1 0 ${-w} 0 Z`;
    case "diamond":
      return `M 0 ${-h} L ${w} 0 L 0 ${h} L ${-w} 0 Z`;
    case "hexagon": {
      const inset = Math.min(h, w / 2);
      return `M ${-w + inset} ${-h} L ${w - inset} ${-h} L ${w} 0 L ${w - inset} ${h} L ${-w + inset} ${h} L ${-w} 0 Z`;
    }
    case "parallelogram": {
      const skew = Math.min(h * 0.6, w / 3);
      return `M ${-w + skew} ${-h} L ${w} ${-h} L ${w - skew} ${h} L ${-w} ${h} Z`;
    }
  }
}

/**
 * Returns a smooth SVG path through the points of an edge.
 */
export function getEdgePath(points: FlowchartPoint[]) {
  const [first, ...rest] = points;
  if (!first) return "";
  if (rest.length <= 1) {
    const last = rest[0] ?? first;
    return `M ${first.x} ${first.y} L ${last.x} ${last.y}`;
  }
  let path = `M ${first.x} ${first.y}`;
  for (let index = 0; index < rest.length - 1; index++) {
    const point = rest[index]!;
    const next = rest[index + 1]!;
    const isLast = index === rest.length - 2;
    const end = isLast
      ? next
      : { x: (point.x + next.x) / 2, y: (point.y + next.y) / 2 };
    path += ` Q ${point.x} ${point.y} ${end.x} ${end.y}`;
  }
  return path;
}

function getSelfLoop(
  box: FlowchartBox,
  shape: FlowchartNodeShape | undefined,
  isVertical: boolean,
  reach: number,
) {
  const spread = 12;
  if (isVertical) {
    const edge = box.x + box.width / 2;
    const top = { x: edge + reach, y: box.y - spread - 8 };
    const bottom = { x: edge + reach, y: box.y + spread + 8 };
    return {
      points: [
        clipToShape(box, shape, top, { x: edge, y: box.y - spread }),
        top,
        bottom,
        clipToShape(box, shape, bottom, { x: edge, y: box.y + spread }),
      ],
      end: { x: edge + reach, y: box.y },
    };
  }
  const edge = box.y + box.height / 2;
  const left = { x: box.x - spread - 8, y: edge + reach };
  const right = { x: box.x + spread + 8, y: edge + reach };
  return {
    points: [
      clipToShape(box, shape, left, { x: box.x - spread, y: edge }),
      left,
      right,
      clipToShape(box, shape, right, { x: box.x + spread, y: edge }),
    ],
    end: { x: box.x, y: edge + reach },
  };
}

function roundedRect(w: number, h: number, radius: number) {
  const r = Math.min(radius, w, h);
  return `M ${-w + r} ${-h} H ${w - r} A ${r} ${r} 0 0 1 ${w} ${-h + r} V ${h - r} A ${r} ${r} 0 0 1 ${w - r} ${h} H ${-w + r} A ${r} ${r} 0 0 1 ${-w} ${h - r} V ${-h + r} A ${r} ${r} 0 0 1 ${-w + r} ${-h} Z`;
}

function measureNode(shape: FlowchartNodeShape, lines: string[]) {
  const textWidth = measureLines(lines, FLOWCHART_NODE_FONT_SIZE);
  const textHeight = lines.length * FLOWCHART_NODE_LINE_HEIGHT;

  switch (shape) {
    case "diamond":
      return {
        width: textWidth + textHeight * 2 + 24,
        height: textHeight * 2 + 32,
      };
    case "circle": {
      const size = Math.max(textWidth, textHeight) + 32;
      return { width: size, height: size };
    }
    case "stadium":
    case "hexagon":
    case "parallelogram":
      return { width: textWidth + textHeight + 40, height: textHeight + 20 };
    case "subroutine":
      return { width: textWidth + 48, height: textHeight + 20 };
    case "cylinder":
      return { width: textWidth + 32, height: textHeight + 34 };
    default:
      return { width: textWidth + 32, height: textHeight + 20 };
  }
}

function wrapText(text: string) {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(" ")) {
      if (line && line.length + word.length + 1 > MAX_LINE_CHARS) {
        lines.push(line);
        line = word;
      } else {
        line = line ? `${line} ${word}` : word;
      }
    }
    lines.push(line);
  }
  return lines;
}

function truncateText(text: string, maxWidth: number, fontSize: number) {
  if (measureText(text, fontSize) <= maxWidth) return text;
  const chars = [
    ...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text),
  ].map((part) => part.segment);
  while (
    chars.length > 1 &&
    measureText(`${chars.join("")}…`, fontSize) > maxWidth
  ) {
    chars.pop();
  }
  return `${chars.join("").trimEnd()}…`;
}

function measureLines(lines: string[], fontSize: number) {
  return Math.max(0, ...lines.map((line) => measureText(line, fontSize)));
}

function measureText(text: string, fontSize: number) {
  let width = 0;
  for (const char of text) {
    if (/[ilj.,:;'|!]/.test(char)) width += 0.28;
    else if (/[frt ()[\]{}\-"]/.test(char)) width += 0.36;
    else if (/[mwMW@%]/.test(char)) width += 0.86;
    else if ((char.codePointAt(0) ?? 0) >= 0x2e80) width += 1;
    else if (/[A-Z0-9?#&]/.test(char)) width += 0.66;
    else width += 0.55;
  }
  return Math.ceil(width * fontSize);
}

function clipToShape(
  box: FlowchartBox,
  shape: FlowchartNodeShape | undefined,
  outside: FlowchartPoint,
  fallback: FlowchartPoint,
) {
  const dx = outside.x - box.x;
  const dy = outside.y - box.y;
  if (dx === 0 && dy === 0) return fallback;
  const a = box.width / 2;
  const b = box.height / 2;

  let scale: number;
  if (shape === "diamond") {
    scale = 1 / (Math.abs(dx) / a + Math.abs(dy) / b);
  } else if (shape === "circle") {
    scale = 1 / Math.sqrt((dx / a) ** 2 + (dy / b) ** 2);
  } else {
    scale = 1 / Math.max(Math.abs(dx) / a, Math.abs(dy) / b);
  }
  if (scale >= 1) return fallback;
  return { x: box.x + dx * scale, y: box.y + dy * scale };
}
