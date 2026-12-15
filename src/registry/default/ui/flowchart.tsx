"use client";

import * as React from "react";

import { cn } from "@/lib/utils";
import {
  FLOWCHART_EDGE_LINE_HEIGHT,
  FLOWCHART_NODE_LINE_HEIGHT,
  type FlowchartLayout,
  getEdgePath,
  getShapePath,
  layoutFlowchart,
} from "@/registry/default/lib/flowchart-layout";
import {
  type Flowchart as FlowchartData,
  type FlowchartEdge,
  type FlowchartError,
  type FlowchartNode,
  type FlowchartNodeShape,
  formatFlowchartError,
  parseFlowchart,
} from "@/registry/default/lib/flowchart-parser";

type EdgeContext = "out" | "in";

interface FocusState {
  id: string;
  context: EdgeContext;
}

interface Graph {
  flowchart: FlowchartData;
  layout: FlowchartLayout;
  nodes: Map<string, FlowchartNode>;
  edges: Map<string, FlowchartEdge>;
  outgoing: Map<string, FlowchartEdge[]>;
  incoming: Map<string, FlowchartEdge[]>;
  subgraphLabels: Map<string, string>;
}

const SHAPE_NAMES: Record<FlowchartNodeShape, string> = {
  rectangle: "step",
  rounded: "step",
  stadium: "terminal",
  subroutine: "subroutine",
  cylinder: "database",
  circle: "circle",
  diamond: "decision",
  hexagon: "preparation",
  parallelogram: "input or output",
};

const MIN_SCALE = 0.8;

const NAVIGATION_HINT =
  "Arrow keys move through the chart. Down follows an outgoing edge to its target, Up follows an incoming edge to its source, Left and Right move between siblings.";

interface FlowchartProps extends Omit<React.ComponentProps<"div">, "children"> {
  /** Mermaid flowchart text to render. */
  chart: string;
  /** Accessible name for the chart; falls back to the chart's `accTitle`. */
  label?: string;
  /** Whether the text outline below the chart starts collapsed, expanded or is left out. */
  outline?: "collapsed" | "expanded" | "hidden";
}

export function Flowchart({
  chart,
  label,
  outline = "collapsed",
  className,
  ...props
}: FlowchartProps) {
  const result = React.useMemo(() => buildGraph(chart), [chart]);

  if ("errors" in result) {
    return (
      <FlowchartErrors
        errors={result.errors}
        className={className}
        {...props}
      />
    );
  }

  return (
    <FlowchartView
      graph={result}
      label={label}
      outline={outline}
      className={className}
      {...props}
    />
  );
}

interface FlowchartViewProps extends Omit<FlowchartProps, "chart"> {
  graph: Graph;
}

function FlowchartView({
  graph,
  label,
  outline,
  className,
  ...props
}: FlowchartViewProps) {
  const { flowchart, layout, nodes, edges, outgoing, incoming } = graph;
  const id = React.useId();
  const descriptionId = `${id}-description`;
  const markerId = `${id}-arrow`;
  const activeMarkerId = `${id}-arrow-active`;
  const itemsRef = React.useRef(new Map<string, SVGGElement>());
  const hasFocusRef = React.useRef(false);
  const [focus, setFocus] = React.useState<FocusState | null>(null);
  const [announcement, setAnnouncement] = React.useState({
    text: "",
    count: 0,
  });

  const firstNode = flowchart.nodes[0];
  const lastNode = flowchart.nodes[flowchart.nodes.length - 1];
  const active =
    focus && (nodes.has(focus.id) || edges.has(focus.id))
      ? focus
      : { id: firstNode?.id ?? "", context: "out" as const };

  const isFocusLost = focus !== null && active !== focus;

  React.useLayoutEffect(() => {
    if (!isFocusLost || !hasFocusRef.current) return;
    const current = document.activeElement;
    if (current && current !== document.body) return;
    setFocus({ id: active.id, context: "out" });
    setAnnouncement((previous) => ({
      text: "The focused item was removed from the chart.",
      count: previous.count + 1,
    }));
    itemsRef.current.get(active.id)?.focus();
  }, [isFocusLost, active.id]);

  const name = label ?? flowchart.title ?? "Flowchart";
  const description = [
    flowchart.description,
    `${countLabel(flowchart.nodes.length, "node")} and ${countLabel(flowchart.edges.length, "edge")}.`,
    NAVIGATION_HINT,
  ]
    .filter(Boolean)
    .join(" ");

  function announce(text: string) {
    setAnnouncement((previous) => ({ text, count: previous.count + 1 }));
  }

  function moveTo(nextId: string, context: EdgeContext = "out") {
    setFocus({ id: nextId, context });
    setAnnouncement((previous) => ({ ...previous, text: "" }));
    itemsRef.current.get(nextId)?.focus();
  }

  function onItemFocus(itemId: string) {
    setFocus((previous) =>
      previous?.id === itemId ? previous : { id: itemId, context: "out" },
    );
  }

  function onKeyDown(event: React.KeyboardEvent<SVGSVGElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const node = nodes.get(active.id);
    const edge = edges.get(active.id);

    switch (event.key) {
      case "ArrowDown": {
        if (node) {
          const next = outgoing.get(node.id)?.[0];
          if (next) moveTo(next.id, "out");
          else announce(`${plain(node.label)} has no outgoing edges.`);
        } else if (edge) {
          moveTo(edge.target);
        }
        break;
      }
      case "ArrowUp": {
        if (node) {
          const previous = incoming.get(node.id)?.[0];
          if (previous) moveTo(previous.id, "in");
          else announce(`${plain(node.label)} has no incoming edges.`);
        } else if (edge) {
          moveTo(edge.source);
        }
        break;
      }
      case "ArrowRight":
      case "ArrowLeft": {
        const step = event.key === "ArrowRight" ? 1 : -1;
        if (node) {
          const index = flowchart.nodes.indexOf(node);
          const next = flowchart.nodes[index + step];
          if (next) moveTo(next.id);
          else announce(step > 0 ? "Last node." : "First node.");
        } else if (edge) {
          const siblings =
            (active.context === "out"
              ? outgoing.get(edge.source)
              : incoming.get(edge.target)) ?? [];
          const next = siblings[siblings.indexOf(edge) + step];
          if (next) {
            moveTo(next.id, active.context);
          } else {
            const end =
              active.context === "out"
                ? `outgoing edge from ${plain(nodes.get(edge.source)?.label ?? "")}`
                : `incoming edge to ${plain(nodes.get(edge.target)?.label ?? "")}`;
            announce(`${step > 0 ? "Last" : "First"} ${end}.`);
          }
        }
        break;
      }
      case "Home":
        if (firstNode) moveTo(firstNode.id);
        break;
      case "End":
        if (lastNode) moveTo(lastNode.id);
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  function itemRef(itemId: string) {
    return (element: SVGGElement | null) => {
      if (!element) return;
      itemsRef.current.set(itemId, element);
      return () => {
        itemsRef.current.delete(itemId);
      };
    };
  }

  return (
    <div
      data-slot="flowchart"
      className={cn("flex flex-col gap-3", className)}
      {...props}
    >
      <div
        data-slot="flowchart-viewport"
        className="overflow-auto rounded-lg border bg-background"
      >
        <svg
          role="graphics-document"
          aria-roledescription="flowchart"
          aria-label={name}
          aria-describedby={descriptionId}
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          style={{
            width: layout.width,
            minWidth: layout.width * MIN_SCALE,
          }}
          className="group/flowchart mx-auto block h-auto max-w-full font-sans"
          onKeyDown={onKeyDown}
          onFocus={() => {
            hasFocusRef.current = true;
          }}
          onBlur={(event) => {
            const next = event.relatedTarget;
            if (next instanceof Node) {
              if (!event.currentTarget.contains(next)) {
                hasFocusRef.current = false;
              }
              return;
            }
            const target = event.target;
            queueMicrotask(() => {
              if (target.isConnected) hasFocusRef.current = false;
            });
          }}
        >
          <defs>
            <ArrowMarker id={markerId} className="text-muted-foreground" />
            <ArrowMarker id={activeMarkerId} className="text-primary" />
          </defs>
          <g aria-hidden="true">
            {flowchart.subgraphs.map((subgraph) => {
              const box = layout.subgraphs.get(subgraph.id);
              if (!box) return null;
              return (
                <g key={subgraph.id} data-slot="flowchart-subgraph">
                  <rect
                    x={box.x - box.width / 2}
                    y={box.y - box.height / 2}
                    width={box.width}
                    height={box.height}
                    rx={8}
                    className="fill-muted/50 stroke-border"
                  />
                  <text
                    x={box.x - box.width / 2 + 10}
                    y={box.y - box.height / 2 + 16}
                    className="fill-muted-foreground text-xs font-medium"
                  >
                    {box.lines[0]}
                  </text>
                </g>
              );
            })}
            {flowchart.edges.map((edge) => {
              const edgeLayout = layout.edges.get(edge.id);
              if (!edgeLayout) return null;
              const isActive = active.id === edge.id;
              return (
                <g
                  key={edge.id}
                  data-slot="flowchart-edge"
                  data-active={isActive ? "" : undefined}
                >
                  <path
                    d={getEdgePath(edgeLayout.points)}
                    fill="none"
                    strokeWidth={edge.stroke === "thick" ? 3 : 1.5}
                    strokeDasharray={
                      edge.stroke === "dotted" ? "4 4" : undefined
                    }
                    markerEnd={
                      edge.hasArrow
                        ? `url(#${isActive ? activeMarkerId : markerId})`
                        : undefined
                    }
                    className={cn(
                      "stroke-muted-foreground",
                      isActive && "group-focus-within/flowchart:stroke-primary",
                    )}
                  />
                  {edgeLayout.label ? (
                    <g
                      transform={`translate(${edgeLayout.label.x} ${edgeLayout.label.y})`}
                    >
                      <rect
                        x={-edgeLayout.label.width / 2}
                        y={-edgeLayout.label.height / 2}
                        width={edgeLayout.label.width}
                        height={edgeLayout.label.height}
                        rx={4}
                        className="fill-background"
                      />
                      <TextLines
                        lines={edgeLayout.label.lines}
                        lineHeight={FLOWCHART_EDGE_LINE_HEIGHT}
                        className="fill-foreground text-xs"
                      />
                    </g>
                  ) : null}
                </g>
              );
            })}
            {flowchart.nodes.map((node) => {
              const box = layout.nodes.get(node.id);
              if (!box) return null;
              return (
                <g
                  key={node.id}
                  data-slot="flowchart-node"
                  data-shape={node.shape}
                  transform={`translate(${box.x} ${box.y})`}
                >
                  <path
                    d={getShapePath(node.shape, box.width, box.height)}
                    className={cn(
                      "stroke-muted-foreground",
                      node.shape === "diamond" ? "fill-muted" : "fill-card",
                    )}
                    strokeWidth={1}
                  />
                  <TextLines
                    lines={box.lines}
                    lineHeight={FLOWCHART_NODE_LINE_HEIGHT}
                    className="fill-card-foreground text-sm"
                  />
                </g>
              );
            })}
          </g>
          {flowchart.nodes.map((node, index) => {
            const box = layout.nodes.get(node.id);
            if (!box) return null;
            const nodeOutgoing = outgoing.get(node.id) ?? [];
            return (
              <React.Fragment key={node.id}>
                <g
                  ref={itemRef(node.id)}
                  role="graphics-symbol"
                  aria-roledescription={SHAPE_NAMES[node.shape]}
                  aria-label={describeNode(graph, node, index)}
                  tabIndex={active.id === node.id ? 0 : -1}
                  transform={`translate(${box.x} ${box.y})`}
                  className="group/item cursor-pointer outline-none"
                  onFocus={() => onItemFocus(node.id)}
                >
                  <path
                    d={getShapePath(node.shape, box.width, box.height)}
                    fill="transparent"
                  />
                  <path
                    d={getShapePath(
                      node.shape,
                      box.width + 10,
                      box.height + 10,
                    )}
                    fill="none"
                    strokeWidth={2}
                    className="stroke-primary opacity-0 group-focus-visible/item:opacity-100"
                  />
                </g>
                {nodeOutgoing.map((edge) => {
                  const edgeLayout = layout.edges.get(edge.id);
                  if (!edgeLayout) return null;
                  const path = getEdgePath(edgeLayout.points);
                  const context =
                    active.id === edge.id ? active.context : "out";
                  return (
                    <g
                      key={edge.id}
                      ref={itemRef(edge.id)}
                      role="graphics-symbol"
                      aria-roledescription={edge.hasArrow ? "arrow" : "line"}
                      aria-label={describeEdge(graph, edge, context)}
                      tabIndex={active.id === edge.id ? 0 : -1}
                      className="group/item cursor-pointer outline-none"
                      onFocus={() => onItemFocus(edge.id)}
                    >
                      <path
                        d={path}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={12}
                        pointerEvents="stroke"
                      />
                      <path
                        d={path}
                        fill="none"
                        strokeWidth={edge.stroke === "thick" ? 7 : 5}
                        strokeLinecap="round"
                        className="stroke-primary opacity-0 group-focus-visible/item:opacity-25"
                      />
                      {edgeLayout.label ? (
                        <rect
                          x={
                            edgeLayout.label.x - edgeLayout.label.width / 2 - 3
                          }
                          y={
                            edgeLayout.label.y - edgeLayout.label.height / 2 - 3
                          }
                          width={edgeLayout.label.width + 6}
                          height={edgeLayout.label.height + 6}
                          rx={6}
                          fill="transparent"
                          strokeWidth={2}
                          className="stroke-primary opacity-0 group-focus-visible/item:opacity-100"
                        />
                      ) : null}
                    </g>
                  );
                })}
              </React.Fragment>
            );
          })}
        </svg>
      </div>
      <p id={descriptionId} hidden>
        {description}
      </p>
      <div aria-live="polite" className="sr-only">
        {announcement.text}
        {announcement.count % 2 === 1 ? " " : ""}
      </div>
      {outline === "hidden" ? null : (
        <FlowchartOutline
          graph={graph}
          activeId={active.id}
          defaultOpen={outline === "expanded"}
        />
      )}
    </div>
  );
}

interface FlowchartOutlineProps {
  graph: Graph;
  activeId: string;
  defaultOpen: boolean;
}

function FlowchartOutline({
  graph,
  activeId,
  defaultOpen,
}: FlowchartOutlineProps) {
  const { flowchart, outgoing, incoming, nodes, subgraphLabels } = graph;

  return (
    <details
      data-slot="flowchart-outline"
      open={defaultOpen}
      className="group/outline rounded-lg border text-sm"
    >
      <summary className="cursor-pointer rounded-lg px-3 py-2 font-medium outline-none select-none focus-visible:ring-2 focus-visible:ring-ring">
        Outline
        <span className="ml-2 font-normal text-muted-foreground">
          {countLabel(flowchart.nodes.length, "node")},{" "}
          {countLabel(flowchart.edges.length, "edge")}
        </span>
      </summary>
      <ol className="flex flex-col gap-1 border-t px-3 py-2">
        {flowchart.nodes.map((node) => {
          const nodeOutgoing = outgoing.get(node.id) ?? [];
          const nodeIncoming = incoming.get(node.id) ?? [];
          const subgraph = node.subgraph
            ? subgraphLabels.get(node.subgraph)
            : undefined;
          return (
            <li
              key={node.id}
              data-active={activeId === node.id ? "" : undefined}
              className="rounded-md px-2 py-1 data-active:bg-accent data-active:text-accent-foreground"
            >
              <span className="font-medium">{plain(node.label)}</span>
              <span className="text-muted-foreground">
                {", "}
                {SHAPE_NAMES[node.shape]}
                {subgraph ? `, in ${subgraph}` : ""}
              </span>
              {nodeOutgoing.length + nodeIncoming.length > 0 ? (
                <ul className="mt-1 flex flex-col gap-0.5 ps-4 text-muted-foreground">
                  {nodeOutgoing.map((edge) => (
                    <li
                      key={edge.id}
                      data-active={activeId === edge.id ? "" : undefined}
                      className="rounded-sm px-1 data-active:bg-accent data-active:text-accent-foreground"
                    >
                      Leads to {plain(nodes.get(edge.target)?.label ?? "")}
                      {edge.label ? `, labeled ${plain(edge.label)}` : ""}
                    </li>
                  ))}
                  {nodeIncoming.map((edge) => (
                    <li key={edge.id} className="px-1">
                      Comes from {plain(nodes.get(edge.source)?.label ?? "")}
                      {edge.label ? `, labeled ${plain(edge.label)}` : ""}
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ol>
    </details>
  );
}

interface FlowchartErrorsProps extends React.ComponentProps<"div"> {
  errors: FlowchartError[];
}

function FlowchartErrors({
  errors,
  className,
  ...props
}: FlowchartErrorsProps) {
  return (
    <div
      data-slot="flowchart-errors"
      className={cn(
        "flex flex-col gap-2 rounded-lg border border-destructive/50 p-4 text-sm",
        className,
      )}
      {...props}
    >
      <p className="font-medium text-destructive">
        The flowchart has {countLabel(errors.length, "error")}
      </p>
      <ul className="flex flex-col gap-1 font-mono text-xs">
        {errors.map((error) => (
          <li key={`${error.line}:${error.column}:${error.message}`}>
            {formatFlowchartError(error)}
          </li>
        ))}
      </ul>
    </div>
  );
}

interface TextLinesProps extends React.ComponentProps<"text"> {
  lines: string[];
  lineHeight: number;
}

function TextLines({ lines, lineHeight, ...props }: TextLinesProps) {
  const offset = ((lines.length - 1) * lineHeight) / 2;
  return (
    <text textAnchor="middle" dominantBaseline="central" {...props}>
      {lines.map((line, index) => (
        <tspan key={`${index}-${line}`} x={0} y={index * lineHeight - offset}>
          {line}
        </tspan>
      ))}
    </text>
  );
}

interface ArrowMarkerProps extends React.ComponentProps<"marker"> {
  id: string;
}

function ArrowMarker(props: ArrowMarkerProps) {
  return (
    <marker
      viewBox="0 0 10 10"
      refX={9}
      refY={5}
      markerWidth={8}
      markerHeight={8}
      markerUnits="userSpaceOnUse"
      orient="auto-start-reverse"
      {...props}
    >
      <path d="M 0 0 L 10 5 L 0 10 Z" fill="currentColor" />
    </marker>
  );
}

function buildGraph(chart: string): Graph | { errors: FlowchartError[] } {
  const result = parseFlowchart(chart);
  if (!result.flowchart) return { errors: result.errors };
  const { flowchart } = result;

  const outgoing = new Map<string, FlowchartEdge[]>();
  const incoming = new Map<string, FlowchartEdge[]>();
  for (const edge of flowchart.edges) {
    outgoing.set(edge.source, [...(outgoing.get(edge.source) ?? []), edge]);
    incoming.set(edge.target, [...(incoming.get(edge.target) ?? []), edge]);
  }

  return {
    flowchart,
    layout: layoutFlowchart(flowchart),
    nodes: new Map(flowchart.nodes.map((node) => [node.id, node])),
    edges: new Map(flowchart.edges.map((edge) => [edge.id, edge])),
    outgoing,
    incoming,
    subgraphLabels: new Map(
      flowchart.subgraphs.map((subgraph) => [
        subgraph.id,
        plain(subgraph.label),
      ]),
    ),
  };
}

function describeNode(graph: Graph, node: FlowchartNode, index: number) {
  const { flowchart, nodes, outgoing, incoming, subgraphLabels } = graph;
  const sources = (incoming.get(node.id) ?? []).map((edge) =>
    plain(nodes.get(edge.source)?.label ?? ""),
  );
  const targets = (outgoing.get(node.id) ?? []).map((edge) =>
    plain(nodes.get(edge.target)?.label ?? ""),
  );
  const subgraph = node.subgraph
    ? subgraphLabels.get(node.subgraph)
    : undefined;

  return [
    plain(node.label),
    `${index + 1} of ${flowchart.nodes.length}`,
    subgraph ? `in ${subgraph}` : null,
    sources.length > 0 ? `from ${listNames(sources)}` : "no incoming edges",
    targets.length > 0 ? `leads to ${listNames(targets)}` : "no outgoing edges",
  ]
    .filter(Boolean)
    .join(", ");
}

function describeEdge(graph: Graph, edge: FlowchartEdge, context: EdgeContext) {
  const { nodes, outgoing, incoming } = graph;
  const source = plain(nodes.get(edge.source)?.label ?? "");
  const target = plain(nodes.get(edge.target)?.label ?? "");
  const siblings =
    (context === "out"
      ? outgoing.get(edge.source)
      : incoming.get(edge.target)) ?? [];
  const position = `${siblings.indexOf(edge) + 1} of ${siblings.length} ${
    context === "out" ? `from ${source}` : `into ${target}`
  }`;

  return [
    `${source} to ${target}`,
    edge.label ? `labeled ${plain(edge.label)}` : null,
    edge.stroke === "solid" ? null : edge.stroke,
    position,
  ]
    .filter(Boolean)
    .join(", ");
}

function listNames(names: string[]) {
  if (names.length <= 3) return names.join(" and ");
  return `${names.slice(0, 3).join(", ")} and ${names.length - 3} more`;
}

function countLabel(count: number, noun: string) {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

function plain(label: string) {
  return label.replace(/\n/g, " ");
}
