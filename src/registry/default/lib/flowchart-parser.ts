export type FlowchartDirection = "TB" | "BT" | "LR" | "RL";

export type FlowchartNodeShape =
  | "rectangle"
  | "rounded"
  | "stadium"
  | "subroutine"
  | "cylinder"
  | "circle"
  | "diamond"
  | "hexagon"
  | "parallelogram";

export type FlowchartEdgeStroke = "solid" | "dotted" | "thick";

export interface FlowchartPosition {
  line: number;
  column: number;
}

export interface FlowchartNode extends FlowchartPosition {
  id: string;
  label: string;
  shape: FlowchartNodeShape;
  subgraph?: string;
}

export interface FlowchartEdge extends FlowchartPosition {
  id: string;
  source: string;
  target: string;
  label?: string;
  stroke: FlowchartEdgeStroke;
  hasArrow: boolean;
}

export interface FlowchartSubgraph extends FlowchartPosition {
  id: string;
  label: string;
  parent?: string;
}

export interface Flowchart {
  direction: FlowchartDirection;
  title?: string;
  description?: string;
  nodes: FlowchartNode[];
  edges: FlowchartEdge[];
  subgraphs: FlowchartSubgraph[];
}

export interface FlowchartError extends FlowchartPosition {
  message: string;
}

export type FlowchartParseResult =
  | { flowchart: Flowchart; errors: [] }
  | { flowchart: null; errors: FlowchartError[] };

interface ShapeSyntax {
  open: string;
  close: string;
  shape: FlowchartNodeShape;
}

interface UnsupportedSyntax {
  pattern: RegExp;
  message: string;
}

interface NodeEntry extends FlowchartNode {
  hasDefinition: boolean;
}

interface LineCursor {
  text: string;
  line: number;
  pos: number;
}

interface ParsedEdge {
  stroke: FlowchartEdgeStroke;
  hasArrow: boolean;
  label?: string;
}

const MAX_ERRORS = 20;

const DIRECTIONS: Record<string, FlowchartDirection> = {
  TB: "TB",
  TD: "TB",
  BT: "BT",
  LR: "LR",
  RL: "RL",
};

const SHAPES: ShapeSyntax[] = [
  { open: "([", close: "])", shape: "stadium" },
  { open: "[[", close: "]]", shape: "subroutine" },
  { open: "[(", close: ")]", shape: "cylinder" },
  { open: "[/", close: "/]", shape: "parallelogram" },
  { open: "((", close: "))", shape: "circle" },
  { open: "{{", close: "}}", shape: "hexagon" },
  { open: "{", close: "}", shape: "diamond" },
  { open: "(", close: ")", shape: "rounded" },
  { open: "[", close: "]", shape: "rectangle" },
];

const UNSUPPORTED_SHAPES: UnsupportedSyntax[] = [
  {
    pattern: /^\(\(\(/,
    message: "Double circle nodes `(((text)))` are unsupported.",
  },
  {
    pattern: /^\(-/,
    message: "Ellipse nodes `(-text-)` are unsupported.",
  },
  {
    pattern: /^\[\\/,
    message:
      "Trapezoid and back-slanted nodes `[\\text\\]` are unsupported. Use `[/text/]` for input or output.",
  },
  {
    pattern: /^>/,
    message: "Asymmetric nodes `>text]` are unsupported.",
  },
  {
    pattern: /^@\{/,
    message:
      "Shape attributes `@{ shape: ... }` are unsupported. Use bracket shapes like `[text]` or `{text}`.",
  },
  {
    pattern: /^:::/,
    message:
      "Class shorthand `:::class` is unsupported. Styling comes from the theme.",
  },
];

const UNSUPPORTED_STATEMENTS = new Set([
  "classDef",
  "class",
  "style",
  "linkStyle",
  "click",
  "callback",
]);

const RESERVED_IDS = new Set(["end", "subgraph", "graph", "flowchart"]);

const ID_PATTERN = /^[\p{L}\p{N}_]+/u;

const EDGE_SYNTAX = "`-->`, `---`, `-.->`, `-.-`, `==>` or `===`";

/**
 * Parses a Mermaid flowchart subset and reports every problem with its line and column.
 */
export function parseFlowchart(source: string): FlowchartParseResult {
  const lines = source.split(/\r?\n/);
  const errors: FlowchartError[] = [];
  const nodes = new Map<string, NodeEntry>();
  const edges: FlowchartEdge[] = [];
  const edgeIds = new Map<string, number>();
  const subgraphs = new Map<string, FlowchartSubgraph>();
  const subgraphStack: FlowchartSubgraph[] = [];
  const subgraphContents = new Map<string, number>();

  let direction: FlowchartDirection | null = null;
  let headerLine = 1;
  let title: string | undefined;
  let description: string | undefined;
  let descriptionBlock: string[] | null = null;
  let autoSubgraphCount = 0;

  function currentSubgraph() {
    return subgraphStack[subgraphStack.length - 1];
  }

  function isDescendant(id: string, ancestor: string) {
    let current = subgraphs.get(id);
    while (current) {
      if (current.id === ancestor) return true;
      current = current.parent ? subgraphs.get(current.parent) : undefined;
    }
    return false;
  }

  function markContent(subgraph: FlowchartSubgraph | undefined) {
    if (!subgraph) return;
    subgraphContents.set(
      subgraph.id,
      (subgraphContents.get(subgraph.id) ?? 0) + 1,
    );
  }

  function recordNode(
    cursor: LineCursor,
    id: string,
    column: number,
    definition?: { label: string; shape: FlowchartNodeShape },
  ) {
    const subgraph = subgraphs.get(id);
    if (subgraph) {
      fail(
        column,
        `\`${id}\` is a subgraph id. Edges to subgraphs are unsupported; connect to a node inside it.`,
      );
    }

    const parent = currentSubgraph();
    markContent(parent);
    const existing = nodes.get(id);

    if (!existing) {
      nodes.set(id, {
        id,
        label: definition?.label ?? id,
        shape: definition?.shape ?? "rectangle",
        subgraph: parent?.id,
        line: cursor.line,
        column,
        hasDefinition: Boolean(definition),
      });
      return;
    }

    if (definition) {
      if (
        existing.hasDefinition &&
        (existing.label !== definition.label ||
          existing.shape !== definition.shape)
      ) {
        fail(
          column,
          `Node \`${id}\` is already defined at ${existing.line}:${existing.column}. Define each node's text and shape once, then refer to it by id.`,
        );
      }
      existing.label = definition.label;
      existing.shape = definition.shape;
      existing.hasDefinition = true;
    }

    if (!parent || existing.subgraph === parent.id) return;
    if (!existing.subgraph || isDescendant(parent.id, existing.subgraph)) {
      existing.subgraph = parent.id;
      return;
    }
    if (isDescendant(existing.subgraph, parent.id)) return;
    fail(
      column,
      `Node \`${id}\` is already in subgraph \`${existing.subgraph}\`. A node can belong to one subgraph.`,
    );
  }

  function addEdge(
    source: string,
    target: string,
    edge: ParsedEdge,
    position: FlowchartPosition,
  ) {
    const key = `${source}->${target}`;
    const count = edgeIds.get(key) ?? 0;
    edgeIds.set(key, count + 1);
    edges.push({
      id: count === 0 ? key : `${key}#${count + 1}`,
      source,
      target,
      label: edge.label,
      stroke: edge.stroke,
      hasArrow: edge.hasArrow,
      ...position,
    });
  }

  function parseNodeRef(cursor: LineCursor): string {
    const start = cursor.pos;
    const rest = cursor.text.slice(start);
    const match = ID_PATTERN.exec(rest);
    if (!match) {
      fail(
        start + 1,
        rest.length === 0
          ? "Expected a node id at the end of the line."
          : `Expected a node id, found \`${rest[0]}\`. Node ids use letters, digits and underscores.`,
      );
    }

    const id = match[0];
    if (RESERVED_IDS.has(id)) {
      fail(
        start + 1,
        `\`${id}\` is a reserved word and can't be a node id. Use another id, like \`${id}Node\`.`,
      );
    }
    cursor.pos += id.length;

    const after = cursor.text.slice(cursor.pos);
    for (const unsupported of UNSUPPORTED_SHAPES) {
      if (unsupported.pattern.test(after)) {
        fail(cursor.pos + 1, unsupported.message);
      }
    }
    if (after.startsWith("@")) {
      fail(
        cursor.pos + 1,
        "Edge ids like `e1@-->` are unsupported. Remove the id.",
      );
    }

    const syntax = SHAPES.find((shape) => after.startsWith(shape.open));
    if (!syntax) {
      recordNode(cursor, id, start + 1);
      return id;
    }

    const label = readLabel(cursor, syntax, id);
    recordNode(cursor, id, start + 1, { label, shape: syntax.shape });
    return id;
  }

  function parseNodeGroup(cursor: LineCursor): string[] {
    const ids = [parseNodeRef(cursor)];
    for (;;) {
      skipSpaces(cursor);
      if (cursor.text[cursor.pos] !== "&") return ids;
      cursor.pos += 1;
      skipSpaces(cursor);
      ids.push(parseNodeRef(cursor));
    }
  }

  function parseChain(cursor: LineCursor) {
    let sources = parseNodeGroup(cursor);
    for (;;) {
      skipSpaces(cursor);
      if (isStatementEnd(cursor)) return;
      const position = { line: cursor.line, column: cursor.pos + 1 };
      const edge = parseEdge(cursor);
      skipSpaces(cursor);
      if (isStatementEnd(cursor)) {
        fail(cursor.pos + 1, "Expected a target node after the edge.");
      }
      const targets = parseNodeGroup(cursor);
      for (const source of sources) {
        for (const target of targets) {
          addEdge(source, target, edge, position);
        }
      }
      sources = targets;
    }
  }

  function parseSubgraph(cursor: LineCursor, column: number) {
    skipSpaces(cursor);
    const rest = cursor.text.slice(cursor.pos);
    let id: string;
    let label: string;

    if (rest.startsWith('"')) {
      label = readQuoted(cursor);
      autoSubgraphCount += 1;
      id = `subgraph${autoSubgraphCount}`;
    } else {
      const match = ID_PATTERN.exec(rest);
      if (!match) {
        fail(
          cursor.pos + 1,
          "Expected a subgraph id, like `subgraph build [Build stage]`.",
        );
      }
      id = match[0];
      cursor.pos += id.length;
      skipSpaces(cursor);
      label = id;
      if (cursor.text[cursor.pos] === "[") {
        label = readLabel(
          cursor,
          { open: "[", close: "]", shape: "rectangle" },
          id,
        );
      }
    }

    skipSpaces(cursor);
    if (!isStatementEnd(cursor)) {
      fail(
        cursor.pos + 1,
        "Subgraph titles with spaces need brackets, like `subgraph build [Build stage]`.",
      );
    }
    if (nodes.has(id) || subgraphs.has(id)) {
      fail(
        column + "subgraph ".length,
        `\`${id}\` is already used as a ${nodes.has(id) ? "node" : "subgraph"} id.`,
      );
    }

    const parent = currentSubgraph();
    markContent(parent);
    const subgraph: FlowchartSubgraph = {
      id,
      label,
      parent: parent?.id,
      line: cursor.line,
      column,
    };
    subgraphs.set(id, subgraph);
    subgraphStack.push(subgraph);
  }

  function parseStatement(cursor: LineCursor) {
    const start = cursor.pos;
    const rest = cursor.text.slice(start);
    const keyword = /^[A-Za-z]+(?=\s|;|$)/.exec(rest)?.[0];

    if (keyword === "subgraph") {
      cursor.pos += keyword.length;
      parseSubgraph(cursor, start + 1);
      return;
    }

    if (keyword === "end") {
      cursor.pos += keyword.length;
      const closed = subgraphStack.pop();
      if (!closed) fail(start + 1, "`end` without an open `subgraph`.");
      if (!subgraphContents.get(closed.id)) {
        fail(
          closed.column,
          `Subgraph \`${closed.id}\` is empty. Put at least one node in it.`,
          closed.line,
        );
      }
      return;
    }

    if (keyword === "direction") {
      fail(
        start + 1,
        "`direction` inside subgraphs is unsupported. Set the direction once in the header.",
      );
    }

    if (keyword && UNSUPPORTED_STATEMENTS.has(keyword)) {
      fail(
        start + 1,
        `\`${keyword}\` statements are unsupported. Styling and interaction come from the component.`,
      );
    }

    if (rest.startsWith("~~~") || /^[\p{L}\p{N}_]+\s*~~~/u.test(rest)) {
      fail(start + 1, "Invisible links `~~~` are unsupported.");
    }

    parseChain(cursor);
  }

  function parseLine(text: string, line: number) {
    const trimmed = text.trim();
    const indent = text.length - text.trimStart().length;

    if (descriptionBlock) {
      const close = trimmed.indexOf("}");
      if (close === -1) {
        descriptionBlock.push(trimmed);
        return;
      }
      descriptionBlock.push(trimmed.slice(0, close).trim());
      description = descriptionBlock.filter(Boolean).join(" ");
      descriptionBlock = null;
      if (trimmed.slice(close + 1).trim()) {
        fail(
          indent + close + 2,
          "Expected the end of the line after `}`.",
          line,
        );
      }
      return;
    }

    if (
      trimmed === "" ||
      (trimmed.startsWith("%%") && !trimmed.startsWith("%%{"))
    ) {
      return;
    }

    if (trimmed.startsWith("%%{")) {
      fail(
        indent + 1,
        "Directives like `%%{init: ...}%%` are unsupported.",
        line,
      );
    }

    const accessibility = /^(accTitle|accDescr)\s*(:|\{)\s*(.*)$/.exec(trimmed);
    if (accessibility) {
      const [, key, separator, value = ""] = accessibility;
      if (key === "accTitle") {
        if (separator !== ":") fail(indent + 1, "Use `accTitle: text`.", line);
        title = value.trim();
        return;
      }
      if (separator === ":") {
        description = value.trim();
        return;
      }
      const close = value.indexOf("}");
      if (close === -1) {
        descriptionBlock = [value.trim()];
        return;
      }
      description = value.slice(0, close).trim();
      const after = value.slice(close + 1);
      if (after.trim()) {
        const gap = after.length - after.trimStart().length;
        fail(
          indent + trimmed.length - value.length + close + gap + 2,
          "Expected the end of the line after `}`.",
          line,
        );
      }
      return;
    }

    const cursor: LineCursor = { text, line, pos: indent };
    while (cursor.pos < text.length) {
      skipSpaces(cursor);
      if (cursor.pos >= text.length) break;
      if (text[cursor.pos] === ";") {
        cursor.pos += 1;
        continue;
      }
      if (text.startsWith("%%", cursor.pos)) {
        fail(cursor.pos + 1, "Comments `%%` must be on their own line.", line);
      }
      parseStatement(cursor);
      skipSpaces(cursor);
      if (cursor.pos < text.length && text[cursor.pos] !== ";") {
        fail(cursor.pos + 1, `Unexpected \`${text[cursor.pos]}\`.`, line);
      }
    }
  }

  function record(error: unknown, line: number) {
    if (!isParseFailure(error)) throw error;
    errors.push({
      line: error.line ?? line,
      column: error.column,
      message: error.message,
    });
  }

  let index = 0;
  for (; index < lines.length; index++) {
    const text = lines[index] ?? "";
    const trimmed = text.trim();
    if (
      trimmed === "" ||
      (trimmed.startsWith("%%") && !trimmed.startsWith("%%{"))
    ) {
      continue;
    }
    headerLine = index + 1;
    const indent = text.length - text.trimStart().length;
    const header = /^(flowchart|graph)(?:\s+([A-Za-z]+))?\s*(?:;(.*))?$/.exec(
      trimmed,
    );

    if (trimmed === "---") {
      errors.push({
        line: headerLine,
        column: indent + 1,
        message: "Frontmatter is unsupported. Start with `flowchart TD`.",
      });
    } else if (trimmed.startsWith("%%{")) {
      errors.push({
        line: headerLine,
        column: indent + 1,
        message: "Directives like `%%{init: ...}%%` are unsupported.",
      });
    } else if (!header) {
      const word = /^\S+/.exec(trimmed)?.[0] ?? "";
      errors.push({
        line: headerLine,
        column: indent + 1,
        message: /^(flowchart|graph)\b/.test(trimmed)
          ? "Expected a direction after the header: `TB`, `TD`, `BT`, `LR` or `RL`."
          : `Expected \`flowchart\` or \`graph\` as the first line, found \`${word}\`. Only flowcharts are supported.`,
      });
    } else {
      const value = header[2];
      const resolved = value ? DIRECTIONS[value] : "TB";
      if (!resolved) {
        errors.push({
          line: headerLine,
          column: indent + trimmed.indexOf(value ?? "") + 1,
          message: `Unknown direction \`${value}\`. Use \`TB\`, \`TD\`, \`BT\`, \`LR\` or \`RL\`.`,
        });
      } else {
        direction = resolved;
        const inline = header[3];
        if (inline?.trim()) {
          const offset = indent + trimmed.length - inline.length;
          try {
            parseLine(" ".repeat(offset) + inline, headerLine);
          } catch (error) {
            record(error, headerLine);
          }
        }
      }
    }
    index += 1;
    break;
  }

  if (!direction) {
    if (errors.length === 0) {
      errors.push({
        line: 1,
        column: 1,
        message: "The flowchart is empty. Start with `flowchart TD`.",
      });
    }
    return { flowchart: null, errors };
  }

  for (; index < lines.length && errors.length < MAX_ERRORS; index++) {
    try {
      parseLine(lines[index] ?? "", index + 1);
    } catch (error) {
      record(error, index + 1);
    }
  }

  if (descriptionBlock) {
    errors.push({
      line: lines.length,
      column: 1,
      message: "`accDescr {` is missing its closing `}`.",
    });
  }

  for (const open of subgraphStack) {
    errors.push({
      line: open.line,
      column: open.column,
      message: `Subgraph \`${open.id}\` is missing its \`end\`.`,
    });
  }

  if (errors.length === 0 && nodes.size === 0) {
    errors.push({
      line: headerLine,
      column: 1,
      message:
        "The flowchart has no nodes. Add one, like `A[Start] --> B[End]`.",
    });
  }

  if (errors.length > 0) {
    return { flowchart: null, errors: errors.slice(0, MAX_ERRORS) };
  }

  return {
    flowchart: {
      direction,
      title,
      description,
      nodes: [...nodes.values()].map(
        ({ hasDefinition: _hasDefinition, ...node }) => node,
      ),
      edges,
      subgraphs: [...subgraphs.values()],
    },
    errors: [],
  };
}

/**
 * Formats a parse error as `line:column message`, the way compilers do.
 */
export function formatFlowchartError(error: FlowchartError) {
  return `${error.line}:${error.column} ${error.message}`;
}

interface ParseFailure extends Error {
  column: number;
  line?: number;
}

function fail(column: number, message: string, line?: number): never {
  throw Object.assign(new Error(message), {
    column,
    line,
    isFlowchartFailure: true,
  });
}

function isParseFailure(error: unknown): error is ParseFailure {
  return (
    error instanceof Error &&
    "isFlowchartFailure" in error &&
    error.isFlowchartFailure === true
  );
}

function skipSpaces(cursor: LineCursor) {
  while (
    cursor.pos < cursor.text.length &&
    /\s/.test(cursor.text[cursor.pos] ?? "")
  ) {
    cursor.pos += 1;
  }
}

function isStatementEnd(cursor: LineCursor) {
  return cursor.pos >= cursor.text.length || cursor.text[cursor.pos] === ";";
}

function readQuoted(cursor: LineCursor) {
  const start = cursor.pos;
  const close = cursor.text.indexOf('"', start + 1);
  if (close === -1) fail(start + 1, 'Unclosed `"`.');
  cursor.pos = close + 1;
  return cleanText(cursor.text.slice(start + 1, close), start + 2, true);
}

function readLabel(cursor: LineCursor, syntax: ShapeSyntax, id: string) {
  const openAt = cursor.pos;
  cursor.pos += syntax.open.length;
  skipSpaces(cursor);

  if (cursor.text[cursor.pos] === '"') {
    const label = readQuoted(cursor);
    skipSpaces(cursor);
    if (!cursor.text.startsWith(syntax.close, cursor.pos)) {
      fail(
        cursor.pos + 1,
        `Expected \`${syntax.close}\` to close node \`${id}\`.`,
      );
    }
    cursor.pos += syntax.close.length;
    return label;
  }

  const close = cursor.text.indexOf(syntax.close, cursor.pos);
  if (close === -1) {
    fail(
      openAt + 1,
      `\`${syntax.open}\` for \`${id}\` is never closed. Expected \`${syntax.close}\` on the same line.`,
    );
  }

  const raw = cursor.text.slice(cursor.pos, close);
  const bracket = /["[\](){}|]/.exec(raw);
  if (bracket) {
    fail(
      cursor.pos + bracket.index + 1,
      `\`${bracket[0]}\` in a label needs quotes, like \`${id}${syntax.open}"text"${syntax.close}\`.`,
    );
  }
  const label = cleanText(raw, cursor.pos + 1, false);
  cursor.pos = close + syntax.close.length;
  return label;
}

function readEdgeLabel(cursor: LineCursor, end: number) {
  const raw = cursor.text.slice(cursor.pos, end);
  const column = cursor.pos + 1;
  const trimmed = raw.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length > 1) {
    return cleanText(trimmed.slice(1, -1), column, true);
  }
  return cleanText(raw, column, false);
}

function cleanText(raw: string, column: number, isQuoted: boolean) {
  if (raw.trim().startsWith("`")) {
    fail(column, "Markdown strings are unsupported. Use plain text.");
  }
  const entity = /#\w+;/.exec(raw);
  if (entity) {
    fail(
      column + entity.index,
      "Entity codes like `#quot;` are unsupported. Write the character inside double quotes.",
    );
  }
  const withBreaks = raw.replace(/<br\s*\/?>/gi, "\n");
  const tag = /<\/?[a-z][^>]*>/i.exec(withBreaks);
  if (tag) {
    fail(
      column,
      "HTML in labels is unsupported, except `<br>` for line breaks.",
    );
  }
  const text = withBreaks
    .split("\n")
    .map((part) => part.trim().replace(/\s+/g, " "))
    .filter(Boolean)
    .join("\n");
  if (!text) {
    fail(column, isQuoted ? "Empty quoted label." : "Empty label.");
  }
  return text;
}

function parseEdge(cursor: LineCursor): ParsedEdge {
  const start = cursor.pos;
  const rest = cursor.text.slice(start);

  if (rest.startsWith("<")) {
    fail(
      start + 1,
      "Bidirectional edges like `<-->` are unsupported. Write two edges.",
    );
  }
  if (rest.startsWith("~~~"))
    fail(start + 1, "Invisible links `~~~` are unsupported.");
  if (rest.startsWith("%%")) {
    fail(start + 1, "Comments `%%` must be on their own line.");
  }

  let edge: ParsedEdge;

  const dotted = /^-(\.+)-(>?)/.exec(rest);
  if (dotted) {
    if (dotted[1] !== ".") {
      fail(
        start + 1,
        "Longer dotted edges are unsupported. Use `-.->` or `-.-`.",
      );
    }
    cursor.pos += dotted[0].length;
    edge = { stroke: "dotted", hasArrow: dotted[2] === ">" };
  } else if (/^-\.\s/.test(rest)) {
    cursor.pos += 2;
    const close = /(\.+)-(>?)/.exec(cursor.text.slice(cursor.pos));
    if (!close) {
      fail(
        start + 1,
        "Dotted edge label is never closed. End it with `.->` or `.-`.",
      );
    }
    const end = cursor.pos + close.index;
    if (close[1] !== ".") {
      fail(
        end + 1,
        "Longer dotted edges are unsupported. Close the label with `.->` or `.-`.",
      );
    }
    const label = readEdgeLabel(cursor, end);
    cursor.pos = end + close[0].length;
    edge = { stroke: "dotted", hasArrow: close[2] === ">", label };
  } else {
    const solid = /^(-{2,}|={2,})([>ox]?)/.exec(rest);
    if (!solid) {
      if (/^[\p{L}\p{N}_-]*@/u.test(rest)) {
        fail(
          start + 1,
          "Edge ids like `e1@-->` are unsupported. Remove the id.",
        );
      }
      fail(
        start + 1,
        `Expected an edge like ${EDGE_SYNTAX}, found \`${rest[0]}\`.`,
      );
    }

    const [token, line = "", head = ""] = solid;
    const char = line[0] === "=" ? "=" : "-";
    const stroke: FlowchartEdgeStroke = char === "=" ? "thick" : "solid";

    if (head === "o" || head === "x") {
      fail(
        start + token.length,
        `Circle and cross arrowheads \`${line}${head}\` are unsupported. Use \`${char}${char}>\`.`,
      );
    }

    const isLabelOpen =
      line.length === 2 && head === "" && /\s/.test(rest[2] ?? "");

    if (isLabelOpen) {
      cursor.pos += 2;
      const closePattern = char === "=" ? /={2,}(>?)/ : /-{2,}(>?)/;
      const close = closePattern.exec(cursor.text.slice(cursor.pos));
      if (!close) {
        fail(
          start + 1,
          `Edge label is never closed. End it with \`${char}${char}>\` or \`${char.repeat(3)}\`.`,
        );
      }
      const end = cursor.pos + close.index;
      const label = readEdgeLabel(cursor, end);
      const hasArrow = close[1] === ">";
      const closeLength = close[0].length - (hasArrow ? 1 : 0);
      if (hasArrow ? closeLength !== 2 : closeLength !== 3) {
        fail(
          end + 1,
          `Use \`${char}${char}>\` or \`${char.repeat(3)}\` to close an edge label. Extra ${char === "=" ? "equals signs" : "dashes"} set rank length, which is unsupported.`,
        );
      }
      cursor.pos = end + close[0].length;
      edge = { stroke, hasArrow, label };
    } else {
      const isArrow = head === ">";
      if (isArrow ? line.length !== 2 : line.length !== 3) {
        fail(
          start + 1,
          `Use \`${char}${char}>\` or \`${char.repeat(3)}\`. Extra ${char === "=" ? "equals signs" : "dashes"} set rank length, which is unsupported.`,
        );
      }
      cursor.pos += token.length;
      edge = { stroke, hasArrow: isArrow };
    }
  }

  const head = cursor.text[cursor.pos];
  if (!edge.hasArrow && (head === "o" || head === "x")) {
    fail(
      cursor.pos + 1,
      "Circle and cross arrowheads are unsupported. End the edge with `>` or put a space before the node id.",
    );
  }

  if (cursor.text[cursor.pos] === "|") {
    if (edge.label) {
      fail(cursor.pos + 1, "This edge already has a label.");
    }
    const close = cursor.text.indexOf("|", cursor.pos + 1);
    if (close === -1) fail(cursor.pos + 1, "Edge label `|` is never closed.");
    cursor.pos += 1;
    edge.label = readEdgeLabel(cursor, close);
    cursor.pos = close + 1;
  }

  return edge;
}
