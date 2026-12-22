"use client";

import * as React from "react";

import { cn } from "@/lib/utils";
import {
  type TreeChartLayout,
  type TreeChartSize,
  getTreeChartLinePath,
  getVisibleNodes,
  layoutTreeChart,
  measureTreeChartText,
} from "@/registry/default/lib/tree-chart-layout";
import {
  type TreeChart as TreeChartData,
  type TreeChartError,
  type TreeChartNode,
  formatTreeChartError,
  parseTreeChart,
} from "@/registry/default/lib/tree-chart-parser";

type TreeChartVariant = "tree" | "org";

interface TreeChartCard extends TreeChartSize {
  isWrapped: boolean;
}

interface TreeChartModel {
  tree: TreeChartData;
  totals: Map<string, number>;
  levels: number;
}

const TYPEAHEAD_TIMEOUT = 500;
const NAME_LINE_HEIGHT = 20;
const ROLE_LINE_HEIGHT = 16;
const MAX_TREE_LINES = 3;
const MAX_ORG_LINES = 2;

const NAVIGATION_HINT =
  "Arrow keys move through the tree. Enter opens or closes a branch.";

interface TreeChartProps extends Omit<React.ComponentProps<"div">, "children"> {
  /** Mermaid flowchart text whose arrows form a tree. */
  chart: string;
  /** Accessible name for the tree; falls back to the chart's `accTitle`. */
  label?: string;
  /** How many levels are open at first; all of them by default. */
  defaultDepth?: number;
  /** Whether the text outline below the tree starts collapsed, expanded or is left out. */
  outline?: "collapsed" | "expanded" | "hidden";
}

export function TreeChart(props: TreeChartProps) {
  return <TreeChartRoot variant="tree" {...props} />;
}

interface OrgChartProps extends TreeChartProps {
  /** Picture URLs by node id; a node without one, or whose picture fails to load, shows its initials. */
  images?: Record<string, string>;
}

export function OrgChart(props: OrgChartProps) {
  return <TreeChartRoot variant="org" {...props} />;
}

interface TreeChartRootProps extends OrgChartProps {
  variant: TreeChartVariant;
}

function TreeChartRoot({
  chart,
  variant,
  label,
  defaultDepth = Infinity,
  outline = "collapsed",
  images,
  className,
  ...props
}: TreeChartRootProps) {
  const result = React.useMemo(() => buildModel(chart), [chart]);
  const [toggled, setToggled] = React.useState(new Map<string, boolean>());

  if ("errors" in result) {
    return (
      <TreeChartErrors
        errors={result.errors}
        className={className}
        {...props}
      />
    );
  }

  return (
    <TreeChartView
      model={result}
      toggled={toggled}
      setToggled={setToggled}
      variant={variant}
      label={label}
      defaultDepth={defaultDepth}
      outline={outline}
      images={images}
      className={className}
      {...props}
    />
  );
}

interface TreeChartViewProps extends Omit<TreeChartRootProps, "chart"> {
  model: TreeChartModel;
  toggled: Map<string, boolean>;
  setToggled: React.Dispatch<React.SetStateAction<Map<string, boolean>>>;
  defaultDepth: number;
}

function TreeChartView({
  model,
  toggled,
  setToggled,
  variant,
  label,
  defaultDepth,
  outline,
  images,
  className,
  ...props
}: TreeChartViewProps) {
  const { tree, totals, levels } = model;
  const isVertical = tree.direction === "TB";
  const hasImages = images !== undefined;
  const descriptionId = React.useId();
  const viewportRef = React.useRef<HTMLDivElement>(null);
  const itemsRef = React.useRef(new Map<string, HTMLDivElement>());
  const hasFocusRef = React.useRef(false);
  const anchorRef = React.useRef<{ id: string; rect: DOMRect } | null>(null);
  const typeaheadRef = React.useRef({ text: "", time: 0 });
  const [focusedId, setFocusedId] = React.useState<string | null>(null);
  const [announcement, setAnnouncement] = React.useState({ key: 0, text: "" });

  const { visible, cards, layout } = React.useMemo(() => {
    const visible = getVisibleNodes(tree, (node) =>
      isNodeExpanded(node, toggled, defaultDepth),
    );
    const cards = new Map(
      visible.map((node) => [node.id, measureCard(node, variant, hasImages)]),
    );
    const layout = layoutTreeChart(
      tree,
      visible,
      (node) => cards.get(node.id) ?? { width: 0, height: 0 },
    );
    return { visible, cards, layout };
  }, [tree, toggled, defaultDepth, variant, hasImages]);

  const firstRoot = tree.roots[0] ?? "";
  const activeId = getActiveId(focusedId, tree, layout);
  const isFocusLost = focusedId !== null && focusedId !== activeId;

  React.useLayoutEffect(() => {
    if (!isFocusLost || !hasFocusRef.current) return;
    const current = document.activeElement;
    if (current && current !== document.body) {
      hasFocusRef.current = false;
      return;
    }
    itemsRef.current.get(activeId)?.focus();
  }, [isFocusLost, activeId]);

  React.useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const root = itemsRef.current.get(firstRoot);
    if (!viewport || !root || viewport.contains(document.activeElement)) return;
    const outer = viewport.getBoundingClientRect();
    const inner = root.getBoundingClientRect();
    if (isVertical) {
      viewport.scrollLeft +=
        inner.left + inner.width / 2 - outer.left - outer.width / 2;
      viewport.scrollTop = 0;
    } else {
      viewport.scrollTop +=
        inner.top + inner.height / 2 - outer.top - outer.height / 2;
      viewport.scrollLeft = 0;
    }
  }, [isVertical, firstRoot]);

  React.useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const viewport = viewportRef.current;
    anchorRef.current = null;
    if (!anchor || !viewport || !layout.boxes.has(anchor.id)) return;
    const item = itemsRef.current.get(anchor.id);
    if (!item) return;
    const rect = item.getBoundingClientRect();
    viewport.scrollLeft += rect.left - anchor.rect.left;
    viewport.scrollTop += rect.top - anchor.rect.top;
  }, [layout]);

  function moveTo(node: TreeChartNode | undefined) {
    if (node) itemsRef.current.get(node.id)?.focus();
  }

  function onItemFocus(id: string) {
    setFocusedId(id);
    // Browsers don't scroll to a focused card that is already partly in view.
    // A pointer's focus stays put, so the card is still under it on release.
    const item = itemsRef.current.get(id);
    if (item?.matches(":focus-visible")) {
      item.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
    const isRecovered = isFocusLost && hasFocusRef.current;
    const isHidden = focusedId !== null && tree.nodes.has(focusedId);
    setAnnouncement(({ key }) => ({
      key: key + 1,
      text: !isRecovered
        ? ""
        : isHidden
          ? "The focused node is now inside a closed branch."
          : "The focused node was removed from the tree.",
    }));
  }

  function setExpanded(ids: string[], isExpanded: boolean, anchorId: string) {
    const anchor = itemsRef.current.get(anchorId);
    if (anchor) {
      anchorRef.current = {
        id: anchorId,
        rect: anchor.getBoundingClientRect(),
      };
    }
    setToggled((previous) => {
      const next = new Map(previous);
      for (const id of ids) next.set(id, isExpanded);
      return next;
    });
  }

  function toggle(node: TreeChartNode) {
    if (node.children.length === 0) return;
    const isExpanded = isNodeExpanded(node, toggled, defaultDepth);
    setExpanded([node.id], !isExpanded, node.id);
  }

  function getSiblings(node: TreeChartNode) {
    if (node.parent === undefined) return tree.roots;
    return tree.nodes.get(node.parent)?.children ?? [];
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const node = tree.nodes.get(activeId);
    if (!node) return;
    const index = visible.indexOf(node);
    const isExpanded = isNodeExpanded(node, toggled, defaultDepth);
    const isRtl = getComputedStyle(event.currentTarget).direction === "rtl";
    const typeahead = typeaheadRef.current;
    const isTyping = event.timeStamp - typeahead.time < TYPEAHEAD_TIMEOUT;

    switch (event.key) {
      case "ArrowDown":
        moveTo(visible[index + 1]);
        break;
      case "ArrowUp":
        moveTo(visible[index - 1]);
        break;
      case isRtl ? "ArrowLeft" : "ArrowRight":
        if (isExpanded) moveTo(visible[index + 1]);
        else toggle(node);
        break;
      case isRtl ? "ArrowRight" : "ArrowLeft":
        if (isExpanded) toggle(node);
        else if (node.parent !== undefined) moveTo(tree.nodes.get(node.parent));
        break;
      case "Home":
        moveTo(visible[0]);
        break;
      case "End":
        moveTo(visible[visible.length - 1]);
        break;
      case "Enter":
        toggle(node);
        break;
      case "*":
        setExpanded(getSiblings(node), true, node.id);
        break;
      default: {
        if (event.key === " " && !isTyping) {
          toggle(node);
          break;
        }
        if (Array.from(event.key).length !== 1) return;
        const text = isTyping ? typeahead.text + event.key : event.key;
        typeaheadRef.current = { text, time: event.timeStamp };
        moveTo(findByName(visible, index, text, variant));
      }
    }
    event.preventDefault();
  }

  function itemRef(id: string) {
    return (element: HTMLDivElement | null) => {
      if (!element) return;
      itemsRef.current.set(id, element);
      return () => {
        itemsRef.current.delete(id);
      };
    };
  }

  const name =
    label ?? tree.title ?? (variant === "org" ? "Org chart" : "Tree");
  const description = [
    tree.description,
    `${countLabel(tree.nodes.size, "node")} on ${countLabel(levels, "level")}.`,
    NAVIGATION_HINT,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      data-slot="tree-chart"
      data-variant={variant}
      className={cn(
        "flex flex-col gap-3 print:max-w-full print:min-w-0",
        className,
      )}
      {...props}
    >
      <div
        ref={viewportRef}
        data-slot="tree-chart-viewport"
        className="max-h-[80vh] overflow-auto rounded-lg border bg-background print:@container print:max-h-none print:overflow-visible print:[contain-intrinsic-inline-size:var(--tree-chart-width)]"
        style={
          { "--tree-chart-width": rem(layout.width) } as React.CSSProperties
        }
      >
        <div
          role="tree"
          aria-label={name}
          aria-describedby={descriptionId}
          className="group/tree relative mx-auto font-sans print:[zoom:min(1,100cqw/var(--tree-chart-width))]"
          style={{ width: rem(layout.width), height: rem(layout.height) }}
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
              // Switching tabs blurs the card but leaves it the active element.
              if (target.isConnected && document.activeElement !== target) {
                hasFocusRef.current = false;
              }
            });
          }}
        >
          <svg
            aria-hidden="true"
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            className="pointer-events-none absolute inset-0 size-full rtl:-scale-x-100"
            fill="none"
          >
            <path
              data-slot="tree-chart-lines"
              d={getLinesPath(visible, tree, layout)}
              className="stroke-muted-foreground"
            />
            <path
              data-slot="tree-chart-active-lines"
              d={getLinesPath(getAncestry(activeId, tree), tree, layout)}
              strokeWidth={2}
              className="stroke-primary opacity-0 group-focus-within/tree:opacity-100"
            />
          </svg>
          {visible.map((node) => {
            const box = layout.boxes.get(node.id);
            const card = cards.get(node.id);
            if (!box || !card) return null;
            const siblings = getSiblings(node);
            const isBranch = node.children.length > 0;
            const isExpanded = isNodeExpanded(node, toggled, defaultDepth);
            const total = totals.get(node.id) ?? 0;
            return (
              <div
                key={node.id}
                ref={itemRef(node.id)}
                role="treeitem"
                data-slot="tree-chart-item"
                aria-label={describeNode(node, total, variant)}
                aria-level={node.level}
                aria-posinset={siblings.indexOf(node.id) + 1}
                aria-setsize={siblings.length}
                aria-expanded={isBranch ? isExpanded : undefined}
                tabIndex={activeId === node.id ? 0 : -1}
                className={cn(
                  "group/item absolute scroll-m-6 rounded-lg border border-muted-foreground bg-card text-card-foreground outline-offset-3 outline-primary select-none focus-visible:outline-2",
                  isBranch ? "cursor-pointer" : "cursor-default",
                )}
                style={{
                  insetInlineStart: rem(box.x),
                  top: rem(box.y),
                  width: rem(box.width),
                  height: rem(box.height),
                }}
                onFocus={() => onItemFocus(node.id)}
                onClick={() => {
                  moveTo(node);
                  toggle(node);
                }}
              >
                {variant === "org" ? (
                  <OrgChartCard
                    node={node}
                    hasPicture={hasImages}
                    image={
                      images && Object.hasOwn(images, node.id)
                        ? images[node.id]
                        : undefined
                    }
                  />
                ) : (
                  <TreeChartCardText node={node} card={card} />
                )}
                {isBranch ? (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute flex items-center",
                      isVertical
                        ? "inset-x-0 -bottom-1.5 h-0 justify-center"
                        : "inset-y-0 start-full -ms-1",
                    )}
                  >
                    <span
                      data-slot="tree-chart-toggle"
                      dir="ltr"
                      className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full border border-muted-foreground bg-background px-1 text-xs text-muted-foreground tabular-nums group-hover/item:text-foreground"
                    >
                      {isExpanded ? "−" : `+${total}`}
                    </span>
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
      <p id={descriptionId} hidden>
        {description}
      </p>
      <div aria-live="polite" className="sr-only">
        <span key={announcement.key}>{announcement.text}</span>
      </div>
      {outline === "hidden" ? null : (
        <TreeChartOutline
          model={model}
          variant={variant}
          activeId={activeId}
          isCollapsed={(node) =>
            node.children.length > 0 &&
            !isNodeExpanded(node, toggled, defaultDepth)
          }
          defaultOpen={outline === "expanded"}
        />
      )}
    </div>
  );
}

interface TreeChartCardTextProps {
  node: TreeChartNode;
  card: TreeChartCard;
}

function TreeChartCardText({ node, card }: TreeChartCardTextProps) {
  return (
    <span
      aria-hidden="true"
      title={node.label}
      className="flex size-full items-center justify-center px-3 text-center text-sm"
    >
      <span
        className={
          card.isWrapped
            ? "line-clamp-3 wrap-anywhere whitespace-pre-line"
            : "whitespace-pre"
        }
      >
        <bdi>{node.label}</bdi>
      </span>
    </span>
  );
}

interface OrgChartCardProps {
  node: TreeChartNode;
  hasPicture: boolean;
  image?: string;
}

function OrgChartCard({ node, hasPicture, image }: OrgChartCardProps) {
  const { name, role } = splitLabel(node.label);

  return (
    <span
      aria-hidden="true"
      title={role ? `${name}\n${role}` : name}
      className="flex size-full items-center gap-3 px-3"
    >
      {hasPicture ? (
        <OrgChartPicture key={image} name={name} src={image} />
      ) : null}
      <span
        className={cn(
          "flex min-w-0 flex-1 flex-col",
          !hasPicture && "text-center",
        )}
      >
        <span className="line-clamp-2 text-sm font-medium wrap-anywhere">
          <bdi>{name}</bdi>
        </span>
        {role ? (
          <span className="line-clamp-2 text-xs wrap-anywhere text-muted-foreground">
            <bdi>{role}</bdi>
          </span>
        ) : null}
      </span>
    </span>
  );
}

interface OrgChartPictureProps {
  name: string;
  src?: string;
}

function OrgChartPicture({ name, src }: OrgChartPictureProps) {
  const [hasFailed, setHasFailed] = React.useState(false);

  // A picture that fails before hydration never fires an error event in React.
  function imageRef(image: HTMLImageElement | null) {
    if (image?.complete && image.naturalWidth === 0) setHasFailed(true);
  }

  return (
    <span
      data-slot="org-chart-picture"
      className="relative flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-xs font-medium text-muted-foreground"
    >
      {getInitials(name)}
      {src && !hasFailed ? (
        <img
          ref={imageRef}
          src={src}
          alt=""
          draggable={false}
          className="absolute inset-0 size-full object-cover"
          onError={() => setHasFailed(true)}
        />
      ) : null}
    </span>
  );
}

interface TreeChartOutlineProps {
  model: TreeChartModel;
  variant: TreeChartVariant;
  activeId: string;
  isCollapsed: (node: TreeChartNode) => boolean;
  defaultOpen: boolean;
}

function TreeChartOutline({
  model,
  variant,
  activeId,
  isCollapsed,
  defaultOpen,
}: TreeChartOutlineProps) {
  const { tree, levels } = model;

  return (
    <details
      data-slot="tree-chart-outline"
      open={defaultOpen}
      className="rounded-lg border text-sm"
    >
      <summary className="cursor-pointer rounded-lg px-3 py-2 font-medium outline-none select-none focus-visible:ring-2 focus-visible:ring-ring">
        Outline{" "}
        <span className="mx-1 font-normal text-muted-foreground">
          {countLabel(tree.nodes.size, "node")}, {countLabel(levels, "level")}
        </span>
      </summary>
      <ol className="flex flex-col gap-0.5 border-t px-3 py-2">
        {[...tree.nodes.values()].map((node) => {
          const { name, role } = splitName(node, variant);
          const parent =
            node.parent === undefined ? undefined : tree.nodes.get(node.parent);
          return (
            <li
              key={node.id}
              data-active={activeId === node.id ? "" : undefined}
              className="rounded-md px-2 py-1 wrap-anywhere data-active:bg-accent data-active:text-accent-foreground forced-colors:data-active:outline-2"
              style={{ marginInlineStart: `${Math.min(node.level - 1, 8)}rem` }}
            >
              <bdi className="font-medium">{name}</bdi>
              <span className="text-muted-foreground">
                {role ? (
                  <>
                    , <bdi>{role}</bdi>
                  </>
                ) : null}
                , level {node.level}
                {parent ? (
                  <>
                    , {variant === "org" ? "reports to" : "under"}{" "}
                    <bdi>{splitName(parent, variant).name}</bdi>
                  </>
                ) : null}
                {isCollapsed(node) ? ", collapsed" : null}
              </span>
            </li>
          );
        })}
      </ol>
    </details>
  );
}

interface TreeChartErrorsProps extends React.ComponentProps<"div"> {
  errors: TreeChartError[];
}

function TreeChartErrors({
  errors,
  className,
  ...props
}: TreeChartErrorsProps) {
  return (
    <div
      data-slot="tree-chart-errors"
      className={cn(
        "flex flex-col gap-2 rounded-lg border border-destructive/50 p-4 text-sm",
        className,
      )}
      {...props}
    >
      <p className="font-medium text-destructive">
        The tree has {countLabel(errors.length, "error")}
      </p>
      <ul className="flex flex-col gap-1 font-mono text-xs wrap-anywhere">
        {errors.map((error, index) => (
          <li key={index}>{formatTreeChartError(error)}</li>
        ))}
      </ul>
    </div>
  );
}

function buildModel(
  chart: string,
): TreeChartModel | { errors: TreeChartError[] } {
  const result = parseTreeChart(chart);
  if (!result.tree) return { errors: result.errors };
  const { tree } = result;

  const nodes = [...tree.nodes.values()];
  const totals = new Map<string, number>();
  for (let index = nodes.length - 1; index >= 0; index--) {
    const node = nodes[index];
    if (!node) continue;
    const total = node.children.reduce(
      (sum, child) => sum + 1 + (totals.get(child) ?? 0),
      0,
    );
    totals.set(node.id, total);
  }
  const levels = nodes.reduce((max, node) => Math.max(max, node.level), 0);
  return { tree, totals, levels };
}

function isNodeExpanded(
  node: TreeChartNode,
  toggled: Map<string, boolean>,
  defaultDepth: number,
) {
  return (
    node.children.length > 0 &&
    (toggled.get(node.id) ?? node.level < defaultDepth)
  );
}

function getActiveId(
  focusedId: string | null,
  tree: TreeChartData,
  layout: TreeChartLayout,
) {
  let id = focusedId ?? undefined;
  while (id !== undefined && !layout.boxes.has(id)) {
    id = tree.nodes.get(id)?.parent;
  }
  return id ?? tree.roots[0] ?? "";
}

function getAncestry(id: string, tree: TreeChartData) {
  const ancestry: TreeChartNode[] = [];
  let node = tree.nodes.get(id);
  while (node) {
    ancestry.push(node);
    node = node.parent === undefined ? undefined : tree.nodes.get(node.parent);
  }
  return ancestry;
}

function getLinesPath(
  nodes: TreeChartNode[],
  tree: TreeChartData,
  layout: TreeChartLayout,
) {
  return nodes
    .flatMap((node) => {
      const child = layout.boxes.get(node.id);
      const parent =
        node.parent === undefined ? undefined : layout.boxes.get(node.parent);
      if (!child || !parent) return [];
      return getTreeChartLinePath(parent, child, tree.direction);
    })
    .join(" ");
}

function measureCard(
  node: TreeChartNode,
  variant: TreeChartVariant,
  hasPicture: boolean,
): TreeChartCard {
  if (variant === "tree") {
    const text = measureTreeChartText(node.label, 14, 176);
    const lines = Math.min(text.lines, MAX_TREE_LINES);
    return {
      isWrapped:
        text.lines > node.label.split("\n").length || text.lines > lines,
      width: Math.max(56, text.width + 26),
      height: lines * NAME_LINE_HEIGHT + 18,
    };
  }

  const { name, role } = splitLabel(node.label);
  const textWidth = hasPicture ? 152 : 166;
  const nameText = measureTreeChartText(name, 14.5, textWidth);
  const roleText = measureTreeChartText(role, 12, textWidth);
  const nameLines = Math.min(nameText.lines, MAX_ORG_LINES);
  const roleLines = role ? Math.min(roleText.lines, MAX_ORG_LINES) : 0;
  const textHeight =
    nameLines * NAME_LINE_HEIGHT + roleLines * ROLE_LINE_HEIGHT;
  return {
    isWrapped: true,
    width: textWidth + 26 + (hasPicture ? 48 : 0),
    height: Math.max(textHeight, hasPicture ? 36 : 0) + 26,
  };
}

function findByName(
  visible: TreeChartNode[],
  index: number,
  text: string,
  variant: TreeChartVariant,
) {
  const search = text.toLowerCase();
  const [first = ""] = search;
  const isRepeated = Array.from(search).every((char) => char === first);
  const query = isRepeated ? first : search;
  // A longer search keeps the current node while it still matches.
  const start = isRepeated ? index + 1 : index;
  return [...visible.slice(start), ...visible.slice(0, start)].find((node) =>
    splitName(node, variant).name.toLowerCase().startsWith(query),
  );
}

function describeNode(
  node: TreeChartNode,
  total: number,
  variant: TreeChartVariant,
) {
  const { name, role } = splitName(node, variant);
  const direct = node.children.length;
  const noun =
    variant === "org"
      ? direct === 1
        ? "direct report"
        : "direct reports"
      : direct === 1
        ? "child"
        : "children";
  return [
    name,
    role,
    direct > 0 ? `${direct} ${noun}` : null,
    total > direct ? `${total} in total` : null,
  ]
    .filter(Boolean)
    .join(", ");
}

function splitName(node: TreeChartNode, variant: TreeChartVariant) {
  if (variant === "org") return splitLabel(node.label);
  return { name: node.label.replace(/\n/g, " "), role: "" };
}

function splitLabel(label: string) {
  const [name = "", ...rest] = label.split("\n");
  return { name, role: rest.join(", ") };
}

function getInitials(name: string) {
  const words = name.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*/gu) ?? [];
  const picked = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  return picked
    .map((word) => Array.from(word ?? "")[0]?.toUpperCase() ?? "")
    .join("");
}

function countLabel(count: number, noun: string) {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

function rem(pixels: number) {
  return `${pixels / 16}rem`;
}
