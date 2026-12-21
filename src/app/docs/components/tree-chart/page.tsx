import type { Metadata } from "next";

import Link from "next/link";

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
  formatTreeChartError,
  parseTreeChart,
} from "@/registry/default/lib/tree-chart-parser";
import { TreeChart } from "@/registry/default/ui/tree-chart";

import { ERROR_CHART, ORG_CHART, ORG_IMAGES, TREE_CHART } from "./examples";
import { TREE_CHART_TRANSCRIPT } from "./transcript";
import { TreeChartPlayground } from "./tree-chart-playground";

const TITLE = "Tree and org chart";
const DESCRIPTION =
  "A tree or org chart drawn from Mermaid text, with branches that keyboard and screen reader users can open, close and walk.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/docs/components/tree-chart" },
};

const USAGE = `import { OrgChart } from "@/components/ui/tree-chart";

const chart = \`flowchart TD
  ada[Ada Lovelace<br>Chief executive] --> grace[Grace Hopper<br>Engineering]
  ada --> kat[Katherine Johnson<br>Operations]\`;

export function Leadership() {
  return (
    <OrgChart
      chart={chart}
      label="Leadership"
      images={{ ada: "/people/ada.jpg" }}
    />
  );
}`;

const PARSE_USAGE = `import {
  formatTreeChartError,
  parseTreeChart,
} from "@/lib/tree-chart-parser";

const { tree, errors } = parseTreeChart(text);
if (!tree) {
  return errors.map(formatTreeChartError).join("\\n");
}`;

const KEYS: [string[], string][] = [
  [
    ["Tab"],
    "Moves focus into the tree, to the last node it was on. The whole tree is one tab stop.",
  ],
  [["↓", "↑"], "Moves to the next or previous node that is showing."],
  [
    ["→"],
    "On a closed branch, opens it. On an open one, moves to its first child.",
  ],
  [["←"], "On an open branch, closes it. Otherwise moves to the parent."],
  [["Enter", "Space"], "Opens or closes the branch."],
  [["Home", "End"], "Moves to the first or last node that is showing."],
  [["*"], "Opens every branch next to the current node."],
  [
    ["A–Z"],
    "Typing part of a name moves to the next node that starts with it.",
  ],
];

const SYNTAX: [string, string][] = [
  [
    "flowchart TD",
    "Header. Also `graph`, and `TB` for top to bottom or `LR` for a tree that grows sideways.",
  ],
  ["a --> b", "`a` is the parent of `b`. `a --- b` means the same."],
  ["a --> b --> c", "Chains"],
  ["a --> b & c", "Several children at once"],
  ["a[Text]", "The node's text. `a(Text)` and `a([Text])` draw the same card."],
  [
    "a[Name<br>Role]",
    "In an org chart, the first line is the name and the rest is the role. A tree keeps the line break.",
  ],
  [
    'a["Text (with brackets)"]',
    "Quotes for text with brackets, quotes or pipes",
  ],
  [
    "accTitle: …, accDescr: …",
    "The tree's accessible name and description. `accDescr { … }` spans lines.",
  ],
  ["%% comment", "Comment, on its own line"],
];

const UNSUPPORTED: [string, string][] = [
  [
    "a --> c, b --> c",
    "Two parents for one node, and loops. Repeat the node under a new id, or use a flowchart.",
  ],
  ["a -->|Yes| b", "Labels on lines. Put the text in the child."],
  ["a -.-> b, a ==> b", "Dotted and thick lines, so no dotted-line reports."],
  ["a{Text}, a((Text)), …", "Shapes, since every node is a card."],
  ["subgraph … end", "Groups. Make the group a node above its members."],
  [
    "flowchart BT, flowchart RL",
    "Trees that grow up or left. On a right-to-left page, trees mirror by themselves.",
  ],
];

const PROPS: [string, string, string, string][] = [
  ["chart", "string", "–", "Mermaid flowchart text. Required."],
  [
    "label",
    "string",
    "accTitle, then “Tree” or “Org chart”",
    "Accessible name for the tree.",
  ],
  [
    "defaultDepth",
    "number",
    "All levels",
    "How many levels are open at first. Use 2 or 3 for a large tree.",
  ],
  [
    "outline",
    '"collapsed" | "expanded" | "hidden"',
    '"collapsed"',
    "The text outline under the tree. Hide it only when the page gives the same information another way.",
  ],
  ["...props", 'ComponentProps<"div">', "–", "Passed to the root element."],
];

const ORG_PROPS: [string, string, string, string][] = [
  [
    "images",
    "Record<string, string>",
    "–",
    "Picture URLs by node id. Without it, cards have no picture. With it, a node that has no picture, or whose picture fails to load, shows initials.",
  ],
];

const errorResult = parseTreeChart(ERROR_CHART);
const ERROR_OUTPUT = errorResult.errors.map(formatTreeChartError).join("\n");

export default function TreeChartPage() {
  return (
    <article className="flex flex-col gap-12">
      <DocsPageHeader title={TITLE} description={DESCRIPTION} />

      <DocsSection id="example" title="Example">
        <DocsProse>
          <p>
            Click a card to close or open its branch, or Tab into the chart and
            use the arrow keys. Edit the text and the chart redraws.
          </p>
        </DocsProse>
        <TreeChartPlayground defaultChart={ORG_CHART} images={ORG_IMAGES} />
      </DocsSection>

      <DocsSection id="installation" title="Installation">
        <InstallCommand args={`add ${REGISTRY_URL}/tree-chart.json`} />
        <DocsProse>
          <p>
            This adds <code>components/ui/tree-chart.tsx</code> with{" "}
            <code>TreeChart</code> and <code>OrgChart</code>, and the parser and
            layout in <code>lib/</code>. It has no npm dependencies and uses
            only <code>cn</code> and your theme tokens, so it works with any
            base and style. The text is read by the same parser as the{" "}
            <Link href="/docs/components/flowchart">flowchart</Link>, and
            installing both keeps one copy of it.
          </p>
        </DocsProse>
      </DocsSection>

      <DocsSection id="usage" title="Usage">
        <CodeBlock code={USAGE} language="tsx" />
        <DocsProse>
          <p>
            Pictures come from the <code>images</code> prop, not from the text,
            so a chart written by an agent or a visitor can&apos;t make the page
            load a URL.
          </p>
        </DocsProse>
      </DocsSection>

      <DocsSection id="tree" title="Tree">
        <DocsProse>
          <p>
            <code>TreeChart</code> draws the same text as plain cards sized to
            their labels. <code>flowchart LR</code> grows sideways, which suits
            branches with many children. <code>defaultDepth</code> sets how many
            levels start open; here it&apos;s 2.
          </p>
        </DocsProse>
        <TreeChart chart={TREE_CHART} defaultDepth={2} />
        <CodeBlock code={TREE_CHART} language="text" />
      </DocsSection>

      <DocsSection id="keyboard" title="Keyboard">
        <DocsProse>
          <p>
            The keys are the ones from the{" "}
            <a href="https://www.w3.org/WAI/ARIA/apg/patterns/treeview/">
              APG tree view pattern
            </a>
            , so they match file trees elsewhere. They follow the tree&apos;s
            structure and work the same in both directions. On a right-to-left
            page, → and ← swap.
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
              The chart is a <code>tree</code> named by <code>label</code> or{" "}
              <code>accTitle</code>. Its description gives the node and level
              counts.
            </li>
            <li>
              Each node is a <code>treeitem</code> with its level, its position
              among its siblings and whether its branch is open. Its name is its
              text and the size of its branch, like “Grace Hopper, Engineering,
              2 direct reports, 3 in total”.
            </li>
            <li>
              Pictures are decoration, since the name is next to them, so screen
              readers skip them.
            </li>
            <li>
              The outline under the chart lists every node with its level and
              parent. It highlights the current node, the one Tab goes to, marks
              closed branches and keeps listing what&apos;s inside them.
            </li>
            <li>
              Nothing animates, so there&apos;s nothing to turn off for reduced
              motion.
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
              pressed. This reader doesn&apos;t speak a changed state by itself,
              so after a branch closes the script reads the node again. It
              isn&apos;t VoiceOver, NVDA or JAWS, which can phrase things
              differently.
            </p>
          </DocsProse>
          <pre
            tabIndex={0}
            role="region"
            aria-label="Screen reader transcript"
            className="max-h-[32rem] overflow-auto rounded-lg border bg-muted/30 p-4 font-mono text-xs leading-5 whitespace-pre-wrap outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {TREE_CHART_TRANSCRIPT}
          </pre>
        </DocsSection>
      </DocsSection>

      <DocsSection id="syntax" title="Syntax">
        <DocsProse>
          <p>
            The part of{" "}
            <a href="https://mermaid.js.org/syntax/flowchart.html">
              Mermaid&apos;s flowchart syntax
            </a>{" "}
            that describes a tree. The same text still renders as a flowchart in
            Mermaid, GitHub and the{" "}
            <Link href="/docs/components/flowchart">Flowchart</Link> component.
            Several roots are fine. They draw next to each other, or stacked
            with
            <code>LR</code>.
          </p>
        </DocsProse>
        <DocsSection id="statements" title="Nodes and arrows" level={3}>
          <DocsTable
            head={["Syntax", "Meaning"]}
            rows={SYNTAX.map(([syntax, meaning]) => [
              <code key="syntax">{syntax}</code>,
              <InlineCode key="meaning" text={meaning} />,
            ])}
          />
        </DocsSection>
        <DocsSection id="unsupported" title="Unsupported" level={3}>
          <DocsProse>
            <p>
              Everything the flowchart doesn&apos;t support, and what a tree
              can&apos;t show:
            </p>
          </DocsProse>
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
            it, so an agent can repair its own output. Syntax errors come first;
            once the text parses, one pass finds everything that keeps it from
            being a tree. The component shows them in place of the chart.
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
        <DocsSection
          id="tree-chart-props"
          title="TreeChart and OrgChart"
          level={3}
        >
          <PropsTable props={PROPS} />
        </DocsSection>
        <DocsSection id="org-chart-props" title="OrgChart only" level={3}>
          <PropsTable props={ORG_PROPS} />
        </DocsSection>
        <DocsSection id="parse-tree-chart" title="parseTreeChart" level={3}>
          <DocsProse>
            <p>
              <code>parseTreeChart(text)</code> returns{" "}
              <code>{"{ tree, errors }"}</code>. On success, <code>tree</code>{" "}
              holds the direction, title, description, the root ids and a map of
              nodes with their parent, children and level, and{" "}
              <code>errors</code> is empty. On failure, <code>tree</code> is{" "}
              <code>null</code> and each error has <code>line</code>,{" "}
              <code>column</code> and <code>message</code>.{" "}
              <code>formatTreeChartError</code> prints one as{" "}
              <code>line:column message</code>.
            </p>
          </DocsProse>
        </DocsSection>
      </DocsSection>
    </article>
  );
}

interface PropsTableProps {
  props: [string, string, string, string][];
}

function PropsTable({ props }: PropsTableProps) {
  return (
    <DocsTable
      head={["Prop", "Type", "Default", "Description"]}
      rows={props.map(([prop, type, fallback, description]) => [
        <code key="prop">{prop}</code>,
        <code key="type" className="whitespace-normal!">
          {type}
        </code>,
        fallback,
        description,
      ])}
    />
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
