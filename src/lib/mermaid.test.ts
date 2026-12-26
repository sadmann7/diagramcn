import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { type Browser, type Page, chromium } from "playwright-core";

const APP = "http://localhost";
const OUTSIDE = "http://outside.test/";
const MERMAID = join(process.cwd(), "node_modules/mermaid/dist");
const PIXEL = `<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>`;

const label = (html: string) => `flowchart TD\nA["${html}"] --> B`;
const config = (json: string) => `%%{init: ${json}}%%\nflowchart TD\nA --> B`;

const outsideContent = {
  "an image in a node label": label(`<img src=${OUTSIDE}>`),
  "an image set in a label": label(`<img srcset=${OUTSIDE}>`),
  "an image in an edge label": `flowchart TD\nA -->|"<img src=${OUTSIDE}>"| B`,
  "an image in a subgraph title": `flowchart TD\nsubgraph S["<img src=${OUTSIDE}>"]\nA\nend`,
  "a picture in a label": label(
    `<picture><source srcset=${OUTSIDE}><img></picture>`,
  ),
  "a video in a label": label(`<video src=${OUTSIDE}></video>`),
  "a video poster in a label": label(`<video poster=${OUTSIDE}></video>`),
  "audio in a label": label(`<audio src=${OUTSIDE}></audio>`),
  "an image button in a label": label(`<input type=image src=${OUTSIDE}>`),
  "a table background in a label": label(
    `<table background=${OUTSIDE}><tr><td>a</td></tr></table>`,
  ),
  "an inline style in a label": label(
    `<b style='background-image:url(${OUTSIDE})'>a</b>`,
  ),
  "an SVG image in a label": label(
    `<svg><image href=${OUTSIDE} width=9 height=9></image></svg>`,
  ),
  "an SVG filter in a label": label(
    `<svg width=9 height=9><filter id=f><feImage href=${OUTSIDE}></feImage></filter><rect width=9 height=9 filter='url(#f)'></rect></svg>`,
  ),
  "an SVG mask in a label": label(
    `<svg width=9 height=9><rect width=9 height=9 mask='url(${OUTSIDE}#a)'></rect></svg>`,
  ),
  "an image node": `flowchart TD\nA@{ img: "${OUTSIDE}" } --> B`,
  "theme CSS in a directive": config(
    `{"themeCSS": ".node, .label { background-image: url(${OUTSIDE}) }"}`,
  ),
  "theme CSS in frontmatter": `---\nconfig:\n  themeCSS: ".node, .label { background-image: url(${OUTSIDE}) }"\n---\nflowchart TD\nA --> B`,
  "a font family in a directive": config(
    `{"fontFamily": "a; background-image: url(${OUTSIDE})"}`,
  ),
  "a looser sanitizer in a directive": `%%{init: {"dompurifyConfig": {"ADD_ATTR": ["src"]}}}%%\n${label(`<img src=${OUTSIDE}>`)}`,
  "a class style": `flowchart TD\nA:::x --> B\nclassDef x font-family:'a&#34&#59background-image:url&#40${OUTSIDE}&#41&#59'`,
  "a sequence diagram": `sequenceDiagram\nparticipant A\nproperties A: {"icon": "${OUTSIDE}"}\nA->>A: a`,
  "a state diagram": `stateDiagram-v2\nA --> B\nclassDef x background-image:url(${OUTSIDE})\nclass A x`,
};

let browser: Browser;
let page: Page;
let requests: string[];

before(async () => {
  browser = await chromium.launch({ channel: "chrome" });
  page = await browser.newPage();

  await page.route("**/*", async (route) => {
    const { origin, pathname } = new URL(route.request().url());
    if (origin !== APP) {
      requests.push(route.request().url());
      return route.fulfill({ contentType: "image/svg+xml", body: PIXEL });
    }
    if (pathname === "/") {
      return route.fulfill({
        contentType: "text/html",
        body: `<script type="importmap">{"imports":{"mermaid":"/mermaid.esm.min.mjs"}}</script><style>:root{--canvas-foreground:rgb(1,2,3)}</style><main></main>`,
      });
    }
    const body =
      pathname === "/app.js"
        ? stripTypeScriptTypes(await readFile("src/lib/mermaid.ts", "utf8"))
        : await readFile(join(MERMAID, pathname));
    return route.fulfill({ contentType: "text/javascript", body });
  });
});

after(() => browser?.close());

async function render(code: string) {
  requests = [];
  await page.goto(APP);
  return page.evaluate(async (code) => {
    const path = "/app.js";
    const { renderMermaid } = await import(path);
    const main = document.querySelector("main");
    try {
      if (main) main.innerHTML = await renderMermaid(code, "neutral");
      return true;
    } catch {
      return false;
    } finally {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }, code);
}

for (const [name, code] of Object.entries(outsideContent)) {
  void test(`loads nothing from outside for ${name}`, async () => {
    await render(code);
    assert.deepEqual(requests, []);
  });
}

void test("keeps line breaks, formatting and class styles", async () => {
  const code = `flowchart TD
A["one<br/>two <b>bold</b> <i>it</i> <code>c</code>"]:::x -->|"a <em>b</em>"| B["\`**md**\`"]
click A href "#" "src/a.tsx"
classDef x fill:#f00,stroke-dasharray:5\\,5`;
  assert.ok(await render(code));
  const labels = await page.locator(".nodeLabel, .edgeLabel p").allInnerTexts();
  assert.deepEqual(labels, ["a b", "one\ntwo bold it c", "md"]);
  assert.equal(
    await page.locator(".nodeLabel :is(b,i,code,strong)").count(),
    4,
  );
});

void test("draws math in the color of the text around it", async () => {
  assert.ok(await render(`flowchart TD\nA["a $$x$$"] -->|"b $$y$$"| B`));
  const colors = await page
    .locator("math")
    .evaluateAll((elements) =>
      elements.map((element) => [
        getComputedStyle(element).color,
        getComputedStyle(element.closest(".nodeLabel, .edgeLabel") ?? element)
          .color,
      ]),
    );
  assert.equal(colors.length, 2);
  for (const [math, text] of colors) assert.equal(math, text);
  assert.ok(colors.some(([math]) => math === "rgb(1, 2, 3)"));
});
