import type { Metadata } from "next";

import { CodeBlock } from "@/components/code-block";
import {
  DocsPageHeader,
  DocsProse,
  DocsSection,
} from "@/components/docs/docs-page";
import { DocsTable } from "@/components/docs/docs-table";
import { InstallCommand } from "@/components/docs/install-command";
import { Kbd } from "@/components/ui/kbd";
import { REGISTRY_URL } from "@/config/docs";
import {
  formatFlowchartError,
  parseFlowchart,
} from "@/registry/default/lib/flowchart-parser";
import { Flowchart } from "@/registry/default/ui/flowchart";

import { DEPLOY_CHART, ERROR_CHART, SUBGRAPH_CHART } from "./examples";
import { FlowchartPlayground } from "./flowchart-playground";
import { FLOWCHART_TRANSCRIPT } from "./transcript";

const TITLE = "Flowchart";
const DESCRIPTION =
  "A flowchart drawn from Mermaid text that keyboard and screen reader users can follow edge by edge.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/docs/components/flowchart" },
};

const USAGE = `import { Flowchart } from "@/components/ui/flowchart";

const chart = \`flowchart TD
  build[Build] --> tests{Tests pass?}
  tests -->|Yes| deploy[Deploy]
  tests -->|No| fix[Fix] --> build\`;

export function Pipeline() {
  return <Flowchart chart={chart} label="Deploy pipeline" />;
}`;

const PARSE_USAGE = `import {
  formatFlowchartError,
  parseFlowchart,
} from "@/lib/flowchart-parser";

const { flowchart, errors } = parseFlowchart(text);
if (!flowchart) {
  return errors.map(formatFlowchartError).join("\\n");
}`;

const KEYS: [string[], string][] = [
  [
    ["Tab"],
    "Moves focus into the chart, to the last node or edge it was on. The whole chart is one tab stop.",
  ],
  [
    ["↓"],
    "On a node, moves to its first outgoing edge. On an edge, moves to the edge's target.",
  ],
  [
    ["↑"],
    "On a node, moves to its first incoming edge. On an edge, moves to the edge's source.",
  ],
  [
    ["→", "←"],
    "On a node, moves to the next or previous node in source order. On an edge, moves to the next or previous edge out of the same node, or into it after ↑.",
  ],
  [["Home", "End"], "Moves to the first or last node."],
];

const SHAPES: [string, string, string][] = [
  ["id[Text]", "Rectangle", "step"],
  ["id(Text)", "Rounded rectangle", "step"],
  ["id([Text])", "Stadium", "terminal"],
  ["id[[Text]]", "Subroutine", "subroutine"],
  ["id[(Text)]", "Cylinder", "database"],
  ["id((Text))", "Circle", "circle"],
  ["id{Text}", "Diamond", "decision"],
  ["id{{Text}}", "Hexagon", "preparation"],
  ["id[/Text/]", "Parallelogram", "input or output"],
];

const SYNTAX: [string, string][] = [
  [
    "flowchart TD",
    "Header. Also `graph`, and the directions `TB`, `TD`, `BT`, `LR` and `RL`. Defaults to `TB`.",
  ],
  ["A --> B", "Arrow"],
  ["A --- B", "Line without an arrowhead"],
  ["A -.-> B, A -.- B", "Dotted arrow and line"],
  ["A ==> B, A === B", "Thick arrow and line"],
  [
    "A -->|Yes| B",
    "Edge label. Also `A -- Yes --> B`, `A -. Yes .-> B` and `A == Yes ==> B`.",
  ],
  ["A --> B --> C", "Chains"],
  ["A & B --> C", "Several sources or targets at once"],
  [
    'A["Text (with brackets)"]',
    "Quotes for labels with brackets, quotes or pipes",
  ],
  ["A[One<br>Two]", "Line break in a label"],
  [
    "subgraph id [Title] … end",
    "Group, which can nest. A node belongs to the innermost group it's mentioned in.",
  ],
  [
    "accTitle: …, accDescr: …",
    "The chart's accessible name and description. `accDescr { … }` spans lines.",
  ],
  ["%% comment", "Comment, on its own line"],
  ["A --> B; B --> C", "Several statements on a line"],
];

const UNSUPPORTED: [string, string][] = [
  [
    "classDef, class, style, linkStyle, :::class",
    "Styling comes from your theme tokens.",
  ],
  ["click, callback", "Interaction comes from the component."],
  [
    "A --o B, A --x B, A <--> B",
    "Circle, cross and two-way arrowheads. Write two edges for a two-way link.",
  ],
  ["A ---> B, A -..-> B", "Longer edges, which set rank length in Mermaid."],
  ["A ~~~ B, e1@-->", "Invisible links and edge ids."],
  ["A(((Text))), A>Text], A[\\Text\\], A@{ shape: … }", "Other shapes."],
  [
    "direction inside subgraphs, edges to subgraphs",
    "Set the direction in the header, and connect nodes inside the group.",
  ],
  [
    '%%{init: …}%%, frontmatter, "`markdown`", HTML, #entity;',
    "Directives, config and rich labels. `<br>` is the one HTML tag allowed.",
  ],
];

const PROPS: [string, string, string, string][] = [
  ["chart", "string", "–", "Mermaid flowchart text. Required."],
  [
    "label",
    "string",
    "accTitle, then “Flowchart”",
    "Accessible name for the chart.",
  ],
  [
    "outline",
    '"collapsed" | "expanded" | "hidden"',
    '"collapsed"',
    "The text outline under the chart. Hide it only when the page gives the same information another way.",
  ],
  ["...props", 'ComponentProps<"div">', "–", "Passed to the root element."],
];

const errorResult = parseFlowchart(ERROR_CHART);
const ERROR_OUTPUT = errorResult.errors.map(formatFlowchartError).join("\n");

export default function FlowchartPage() {
  return (
    <article className="flex flex-col gap-12">
      <DocsPageHeader title={TITLE} description={DESCRIPTION} />

      <DocsSection id="example" title="Example">
        <DocsProse>
          <p>
            Edit the text and the chart redraws. Tab into the chart and use the
            arrow keys to follow edges.
          </p>
        </DocsProse>
        <FlowchartPlayground defaultChart={DEPLOY_CHART} />
      </DocsSection>

      <DocsSection id="installation" title="Installation">
        <InstallCommand args={`add ${REGISTRY_URL}/flowchart.json`} />
        <DocsProse>
          <p>
            This adds <code>components/ui/flowchart.tsx</code>, the parser and
            layout in <code>lib/</code>, and{" "}
            <a href="https://github.com/dagrejs/dagre">@dagrejs/dagre</a> for
            layout. It uses only <code>cn</code> and your theme tokens, so it
            works with any base and style.
          </p>
        </DocsProse>
      </DocsSection>

      <DocsSection id="usage" title="Usage">
        <CodeBlock code={USAGE} language="tsx" />
      </DocsSection>

      <DocsSection id="groups" title="Groups and direction">
        <DocsProse>
          <p>
            Subgraphs draw as labeled groups, and screen readers hear the group
            with each node in it.
          </p>
        </DocsProse>
        <Flowchart chart={SUBGRAPH_CHART} />
        <CodeBlock code={SUBGRAPH_CHART} language="text" />
      </DocsSection>

      <DocsSection id="keyboard" title="Keyboard">
        <DocsProse>
          <p>
            Focus moves along the chart&apos;s structure, not its pixels, so the
            same keys work in every direction. Edges are stops of their own, so
            you choose which branch of a decision to follow.
          </p>
        </DocsProse>
        <DocsTable
          head={["Key", "Action"]}
          rows={KEYS.map(([keys, action]) => [
            <span key="keys" className="flex gap-1">
              {keys.map((key) => (
                <Kbd key={key}>{key}</Kbd>
              ))}
            </span>,
            action,
          ])}
        />
      </DocsSection>

      <DocsSection id="accessibility" title="Accessibility">
        <DocsProse>
          <ul className="flex list-disc flex-col gap-2 ps-5">
            <li>
              The chart is a <code>graphics-document</code> named by{" "}
              <code>label</code> or <code>accTitle</code>. Its description gives
              the node and edge counts and the keys.
            </li>
            <li>
              Each node is a <code>graphics-symbol</code> named from its text,
              with its position, its group, where it comes from and where it
              leads, like “Build, 2 of 6, from Push to main and Fix the failing
              test, leads to Tests pass?”. Its role description is the
              shape&apos;s meaning, like “decision”.
            </li>
            <li>
              Each edge is named from both ends and its label, with its place
              among its siblings, like “Tests pass? to Deploy to staging,
              labeled Yes, 1 of 2 from Tests pass?”.
            </li>
            <li>
              Keys with nowhere to go are announced in a polite live region,
              like “Live in production has no outgoing edges.”
            </li>
            <li>
              The outline under the chart is a nested list of the same nodes and
              edges, and it highlights the item that has focus in the chart.
            </li>
          </ul>
        </DocsProse>
        <DocsSection
          id="screen-reader-transcript"
          title="Screen reader transcript"
          level={3}
        >
          <DocsProse>
            <p>
              What a screen reader announced for the example above, one key at a
              time. Recorded with the Guidepup Virtual Screen Reader in
              Chromium. Lines starting with <code>---</code> are the key
              pressed. It isn&apos;t VoiceOver, NVDA or JAWS, which can phrase
              things differently.
            </p>
          </DocsProse>
          <pre
            tabIndex={0}
            role="region"
            aria-label="Screen reader transcript"
            className="max-h-[32rem] overflow-auto rounded-lg border bg-muted/30 p-4 font-mono text-xs leading-5 whitespace-pre-wrap outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {FLOWCHART_TRANSCRIPT}
          </pre>
        </DocsSection>
      </DocsSection>

      <DocsSection id="syntax" title="Syntax">
        <DocsProse>
          <p>
            A strict subset of{" "}
            <a href="https://mermaid.js.org/syntax/flowchart.html">
              Mermaid&apos;s flowchart syntax
            </a>
            . Anything outside it is an error with a line and column, never a
            chart drawn differently from what Mermaid would draw.
          </p>
        </DocsProse>
        <DocsSection id="shapes" title="Shapes" level={3}>
          <DocsTable
            head={["Syntax", "Shape", "Announced as"]}
            rows={SHAPES.map(([syntax, shape, role]) => [
              <code key="syntax">{syntax}</code>,
              shape,
              role,
            ])}
          />
        </DocsSection>
        <DocsSection id="statements" title="Edges and statements" level={3}>
          <DocsTable
            head={["Syntax", "Meaning"]}
            rows={SYNTAX.map(([syntax, meaning]) => [
              <code key="syntax">{syntax}</code>,
              <InlineCode key="meaning" text={meaning} />,
            ])}
          />
        </DocsSection>
        <DocsSection id="unsupported" title="Unsupported" level={3}>
          <DocsTable
            head={["Syntax", "Why"]}
            rows={UNSUPPORTED.map(([syntax, reason]) => [
              <code key="syntax" className="whitespace-normal!">
                {syntax}
              </code>,
              <InlineCode key="reason" text={reason} />,
            ])}
          />
        </DocsSection>
      </DocsSection>

      <DocsSection id="errors" title="Errors">
        <DocsProse>
          <p>
            Errors give the line and column, say what was found and how to fix
            it, so an agent can repair its own output. Each line reports its
            first error and parsing goes on, so one pass finds them all. The
            component shows them in place of the chart.
          </p>
        </DocsProse>
        <CodeBlock code={ERROR_CHART} language="text" />
        <pre className="overflow-x-auto rounded-lg border border-destructive/40 p-4 font-mono text-xs leading-5 whitespace-pre-wrap">
          {ERROR_OUTPUT}
        </pre>
        <DocsProse>
          <p>
            To check text before rendering it, for example in an agent&apos;s
            tool, call the parser yourself.
          </p>
        </DocsProse>
        <CodeBlock code={PARSE_USAGE} language="tsx" />
      </DocsSection>

      <DocsSection id="api" title="API reference">
        <DocsSection id="flowchart-props" title="Flowchart" level={3}>
          <DocsTable
            head={["Prop", "Type", "Default", "Description"]}
            rows={PROPS.map(([prop, type, fallback, description]) => [
              <code key="prop">{prop}</code>,
              <code key="type" className="whitespace-normal!">
                {type}
              </code>,
              fallback,
              description,
            ])}
          />
        </DocsSection>
        <DocsSection id="parse-flowchart" title="parseFlowchart" level={3}>
          <DocsProse>
            <p>
              <code>parseFlowchart(text)</code> returns{" "}
              <code>{"{ flowchart, errors }"}</code>. On success,{" "}
              <code>flowchart</code> holds the direction, title, description,
              nodes, edges and subgraphs, and <code>errors</code> is empty. On
              failure, <code>flowchart</code> is <code>null</code> and each
              error has <code>line</code>, <code>column</code> and{" "}
              <code>message</code>. <code>formatFlowchartError</code> prints one
              as <code>line:column message</code>.
            </p>
          </DocsProse>
        </DocsSection>
      </DocsSection>
    </article>
  );
}

function InlineCode({ text }: { text: string }) {
  return text
    .split(/(`[^`]+`)/)
    .map((part, index) =>
      part.startsWith("`") ? (
        <code key={index}>{part.slice(1, -1)}</code>
      ) : (
        part
      ),
    );
}
