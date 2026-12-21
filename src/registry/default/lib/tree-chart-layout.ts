import type {
  TreeChart,
  TreeChartNode,
} from "@/registry/default/lib/tree-chart-parser";

export interface TreeChartSize {
  width: number;
  height: number;
}

export interface TreeChartBox extends TreeChartSize {
  x: number;
  y: number;
}

export interface TreeChartLayout extends TreeChartSize {
  /** Boxes by node id, measured from the top and the side the page's text starts on. */
  boxes: Map<string, TreeChartBox>;
}

interface Contour {
  start: number[];
  end: number[];
}

export const TREE_CHART_LEVEL_GAP = 48;

const SIBLING_GAP = 16;
const PADDING = 24;
const CORNER = 6;

/**
 * Lays out the visible nodes of a tree in levels, with every parent centered over its children.
 */
export function layoutTreeChart(
  tree: TreeChart,
  visible: TreeChartNode[],
  getSize: (node: TreeChartNode) => TreeChartSize,
): TreeChartLayout {
  const isVertical = tree.direction === "TB";
  const cross = new Map<string, number>();
  const levelSizes: number[] = [];

  for (const node of visible) {
    const size = getSize(node);
    cross.set(node.id, isVertical ? size.width : size.height);
    const main = isVertical ? size.height : size.width;
    levelSizes[node.level - 1] = Math.max(
      levelSizes[node.level - 1] ?? 0,
      main,
    );
  }

  // Offsets are from the parent's center, so moving a subtree moves one number.
  const offsets = new Map<string, number>();
  const contours = new Map<string, Contour>();
  for (let index = visible.length - 1; index >= 0; index--) {
    const node = visible[index];
    if (!node) continue;
    const half = (cross.get(node.id) ?? 0) / 2;
    const contour: Contour = { start: [-half], end: [half] };
    const children = node.children.filter((child) => contours.has(child));
    if (children.length > 0) {
      const below = placeSiblings(children, contours, offsets);
      contour.start.push(...below.start);
      contour.end.push(...below.end);
    }
    contours.set(node.id, contour);
  }
  const outer = placeSiblings(tree.roots, contours, offsets);
  const crossStart = Math.min(...outer.start);
  const crossSize = Math.max(...outer.end) - crossStart;

  const levelStarts: number[] = [];
  let mainSize = PADDING;
  for (const size of levelSizes) {
    levelStarts.push(mainSize);
    mainSize += size + TREE_CHART_LEVEL_GAP;
  }
  mainSize += PADDING - TREE_CHART_LEVEL_GAP;

  const centers = new Map<string, number>();
  const boxes = new Map<string, TreeChartBox>();
  for (const node of visible) {
    const origin = node.parent === undefined ? 0 : centers.get(node.parent);
    const center = (origin ?? 0) + (offsets.get(node.id) ?? 0);
    centers.set(node.id, center);
    const size = cross.get(node.id) ?? 0;
    const crossAt = Math.round(center - size / 2 - crossStart + PADDING);
    const mainAt = levelStarts[node.level - 1] ?? 0;
    const main = levelSizes[node.level - 1] ?? 0;
    boxes.set(
      node.id,
      isVertical
        ? { x: crossAt, y: mainAt, width: size, height: main }
        : { x: mainAt, y: crossAt, width: main, height: size },
    );
  }

  const paddedCross = Math.ceil(crossSize + PADDING * 2);
  return {
    boxes,
    width: isVertical ? paddedCross : mainSize,
    height: isVertical ? mainSize : paddedCross,
  };
}

/**
 * Lists the nodes with no collapsed parent above them, each parent before its children.
 */
export function getVisibleNodes(
  tree: TreeChart,
  isExpanded: (node: TreeChartNode) => boolean,
) {
  const shown = new Set<string>();
  const visible: TreeChartNode[] = [];
  for (const node of tree.nodes.values()) {
    if (node.parent !== undefined) {
      const parent = tree.nodes.get(node.parent);
      if (!parent || !shown.has(parent.id) || !isExpanded(parent)) continue;
    }
    shown.add(node.id);
    visible.push(node);
  }
  return visible;
}

/**
 * Returns an SVG path from a parent's edge to a child's, with one rounded elbow at each turn.
 */
export function getTreeChartLinePath(
  parent: TreeChartBox,
  child: TreeChartBox,
  direction: TreeChart["direction"],
) {
  const isVertical = direction === "TB";
  const from = isVertical
    ? { main: parent.y + parent.height, cross: parent.x + parent.width / 2 }
    : { main: parent.x + parent.width, cross: parent.y + parent.height / 2 };
  const to = isVertical
    ? { main: child.y, cross: child.x + child.width / 2 }
    : { main: child.x, cross: child.y + child.height / 2 };
  const middle = (from.main + to.main) / 2;
  const distance = to.cross - from.cross;
  const point = (main: number, cross: number) =>
    isVertical ? `${cross} ${main}` : `${main} ${cross}`;

  if (Math.abs(distance) < 1) {
    return `M ${point(from.main, from.cross)} L ${point(to.main, from.cross)}`;
  }
  const corner = Math.min(CORNER, Math.abs(distance) / 2);
  const turn = Math.sign(distance) * corner;
  return [
    `M ${point(from.main, from.cross)}`,
    `L ${point(middle - corner, from.cross)}`,
    `Q ${point(middle, from.cross)} ${point(middle, from.cross + turn)}`,
    `L ${point(middle, to.cross - turn)}`,
    `Q ${point(middle, to.cross)} ${point(middle + corner, to.cross)}`,
    `L ${point(to.main, to.cross)}`,
  ].join(" ");
}

/**
 * Estimates how many lines text takes at a width, and how wide the longest one is.
 */
export function measureTreeChartText(
  text: string,
  fontSize: number,
  maxWidth: number,
) {
  let lines = 0;
  let width = 0;
  for (const paragraph of text.split("\n")) {
    let line = 0;
    lines += 1;
    for (const word of paragraph.split(" ")) {
      const wordWidth = measureText(word, fontSize);
      const spaced = line === 0 ? wordWidth : line + fontSize * 0.3 + wordWidth;
      if (spaced <= maxWidth) {
        line = spaced;
      } else if (wordWidth <= maxWidth) {
        lines += 1;
        line = wordWidth;
      } else {
        // The browser starts a word that has to break on its own line.
        if (line > 0) lines += 1;
        lines += Math.ceil(wordWidth / maxWidth) - 1;
        line = maxWidth;
      }
      width = Math.max(width, line);
    }
  }
  return { lines, width: Math.ceil(width) };
}

// Packing against the start and against the end are both free of overlaps, so
// their average is too, and it spreads small branches between large ones.
function placeSiblings(
  ids: string[],
  contours: Map<string, Contour>,
  offsets: Map<string, number>,
): Contour {
  const items = ids.map((id) => contours.get(id) ?? { start: [0], end: [0] });
  const fromStart: number[] = [];
  const packed: Contour = { start: [], end: [] };
  for (const [index, item] of items.entries()) {
    const at = index === 0 ? 0 : getClearance(packed.end, item.start);
    fromStart.push(at);
    for (const [depth, end] of item.end.entries()) packed.end[depth] = at + end;
  }

  const last = fromStart[fromStart.length - 1] ?? 0;
  const fromEnd: number[] = [];
  for (let index = items.length - 1; index >= 0; index--) {
    const item = items[index];
    if (!item) continue;
    const at =
      index === items.length - 1
        ? last
        : -getClearance(negate(packed.start), negate(item.end));
    fromEnd[index] = at;
    for (const [depth, start] of item.start.entries()) {
      packed.start[depth] = at + start;
    }
  }

  const centers = fromStart.map(
    (at, index) => (at + (fromEnd[index] ?? at)) / 2,
  );
  const middle = ((centers[0] ?? 0) + (centers[centers.length - 1] ?? 0)) / 2;
  const contour: Contour = { start: [], end: [] };
  for (const [index, item] of items.entries()) {
    const at = (centers[index] ?? 0) - middle;
    offsets.set(ids[index] ?? "", at);
    for (const [depth, start] of item.start.entries()) {
      contour.start[depth] = Math.min(
        contour.start[depth] ?? Infinity,
        at + start,
      );
    }
    for (const [depth, end] of item.end.entries()) {
      contour.end[depth] = Math.max(contour.end[depth] ?? -Infinity, at + end);
    }
  }
  return contour;
}

function getClearance(end: number[], start: number[]) {
  let clearance = -Infinity;
  for (let depth = 0; depth < Math.min(end.length, start.length); depth++) {
    clearance = Math.max(
      clearance,
      (end[depth] ?? 0) - (start[depth] ?? 0) + SIBLING_GAP,
    );
  }
  return clearance;
}

function negate(values: number[]) {
  return values.map((value) => -value);
}

function measureText(text: string, fontSize: number) {
  let width = 0;
  for (const char of text) {
    if (/[\p{M}\p{Cf}]/u.test(char)) continue;
    if (/[ilj.,:;'|!]/.test(char)) width += 0.36;
    else if (/[frt ()[\]{}\-"]/.test(char)) width += 0.42;
    else if (/[mwMW@%]/.test(char)) width += 1;
    else if (char >= "\u{1f000}") width += 1.4;
    else if (char >= "\u2e80" || /\p{S}/u.test(char)) width += 1.05;
    else if (/[\p{Lu}0-9?#&]/u.test(char)) width += 0.76;
    else width += char > "\u007f" ? 0.68 : 0.6;
  }
  return width * fontSize;
}
