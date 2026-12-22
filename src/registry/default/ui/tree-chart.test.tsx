import { Window } from "happy-dom";
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import * as React from "react";
import { type Root, createRoot } from "react-dom/client";

import { TreeChart } from "@/registry/default/ui/tree-chart";

const CHART = "flowchart TD\n a --> b --> c\n a --> d --> e";

const browser = new Window();
const globals = {
  window: browser,
  document: browser.document,
  Element: browser.Element,
  Node: browser.Node,
  getComputedStyle: browser.getComputedStyle.bind(browser),
  IS_REACT_ACT_ENVIRONMENT: true,
};
Object.assign(globalThis, globals);

let root: Root;

beforeEach(() => {
  document.body.innerHTML = "<div></div>";
  const container = document.body.firstElementChild;
  assert.ok(container);
  root = createRoot(container);
});

afterEach(async () => {
  await React.act(async () => root.unmount());
});

void test("moves focus to the closed branch a chart update hides the focused node in", async () => {
  await render(CHART);
  await focus("d");
  await press("ArrowLeft");
  assert.equal(getItem("d").getAttribute("aria-expanded"), "false");
  await focus("c");

  await render("flowchart TD\n a --> b\n a --> d --> e\n d --> c");
  assert.equal(getFocusedName(), "d");
  assert.equal(getItem("d").tabIndex, 0);
  assert.equal(
    getAnnouncement(),
    "The focused node is now inside a closed branch.",
  );
});

void test("moves focus to the parent when a lower default depth hides the focused node", async () => {
  await render(CHART);
  await focus("c");

  await render(CHART, 2);
  assert.equal(getFocusedName(), "b");
});

void test("recovers focus when the update arrives in a background tab", async () => {
  await render(CHART);
  await focus("c");
  const blur = new browser.FocusEvent("focusout", { bubbles: true });
  await React.act(async () => {
    getItem("c").dispatchEvent(blur as unknown as Event);
  });

  await render(CHART, 2);
  assert.equal(getFocusedName(), "b");
  assert.equal(
    getAnnouncement(),
    "The focused node is now inside a closed branch.",
  );
});

void test("announces the same message again when focus moves twice", async () => {
  await render("flowchart TD\n a --> b --> c --> d");
  await focus("d");
  await render("flowchart TD\n a --> b --> c --> d", 3);
  const first = document.querySelector("[aria-live]")?.firstChild;
  await render("flowchart TD\n a --> b --> c --> d", 2);
  assert.equal(getFocusedName(), "b");
  assert.ok(first && !first.isConnected);
});

void test("moves focus to the root when a chart update removes the focused node", async () => {
  await render(CHART);
  await focus("c");

  await render("flowchart TD\n a --> b\n a --> d --> e");
  assert.equal(getFocusedName(), "a");
  assert.equal(
    getAnnouncement(),
    "The focused node was removed from the tree.",
  );
});

void test("doesn't take focus back after the update moved it elsewhere", async () => {
  await render(CHART);
  await focus("c");
  const button = document.createElement("button");
  document.body.append(button);
  await React.act(async () => {
    root.render(
      <TreeChart
        chart={CHART}
        defaultDepth={2}
        // Refs attach before layout effects, like an autofocused field.
        ref={() => button.focus()}
      />,
    );
  });
  await React.act(async () => button.blur());

  await render(CHART, 1);
  assert.equal(document.activeElement?.tagName, "BODY");
});

void test("leaves focus alone when it was outside the tree", async () => {
  await render(CHART);
  await focus("c");
  const button = document.createElement("button");
  button.setAttribute("aria-label", "Outside");
  document.body.append(button);
  await React.act(async () => button.focus());

  await render("flowchart TD\n a --> b");
  assert.equal(getFocusedName(), "Outside");
  assert.equal(getAnnouncement(), "");
});

async function render(chart: string, defaultDepth?: number) {
  await React.act(async () =>
    root.render(<TreeChart chart={chart} defaultDepth={defaultDepth} />),
  );
}

async function focus(id: string) {
  await React.act(async () => getItem(id).focus());
}

async function press(key: string) {
  const event = new browser.KeyboardEvent("keydown", { key, bubbles: true });
  await React.act(async () => {
    document.activeElement?.dispatchEvent(event as unknown as Event);
  });
}

function getItem(name: string) {
  const items = document.querySelectorAll<HTMLElement>("[role=treeitem]");
  const item = [...items].find(
    (item) => item.getAttribute("aria-label")?.split(",")[0] === name,
  );
  assert.ok(item, `No visible node is named ${name}.`);
  return item;
}

// Comparing elements instead would print the whole DOM on failure, which hangs.
function getFocusedName() {
  const label = document.activeElement?.getAttribute("aria-label");
  return label?.split(",")[0];
}

function getAnnouncement() {
  return document.querySelector("[aria-live]")?.textContent;
}
