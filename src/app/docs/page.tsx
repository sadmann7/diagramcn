import type { Metadata } from "next";

import Link from "next/link";

import { CodeBlock } from "@/components/code-block";
import {
  DocsPageHeader,
  DocsProse,
  DocsSection,
} from "@/components/docs/docs-page";
import { InstallCommand } from "@/components/docs/install-command";
import { REGISTRY_URL } from "@/config/docs";

const TITLE = "Introduction";
const DESCRIPTION =
  "Diagram components for shadcn/ui, written as text and readable by keyboard and screen reader users.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/docs" },
};

const COMPONENTS_JSON = `{
  "registries": {
    "@diagramcn": "${REGISTRY_URL}/{name}.json"
  }
}`;

export default function DocsIndexPage() {
  return (
    <article className="flex flex-col gap-12">
      <DocsPageHeader title={TITLE} description={DESCRIPTION} />

      <DocsSection id="why" title="Why">
        <DocsProse>
          <p>
            Most diagrams on the web are pictures to a screen reader: a name for
            the whole thing, then loose labels with no connections. diagramcn
            components take the Mermaid text agents and people already write,
            draw it with your theme tokens, and expose it as a structure you can
            walk. Every node and edge is named from its own label, arrow keys
            follow edges in both directions, the chart is a single tab stop, and
            a text outline stays in sync with the drawing.
          </p>
          <p>
            Each component page publishes a screen reader transcript, so you can
            check what users hear before you install it.
          </p>
        </DocsProse>
      </DocsSection>

      <DocsSection id="installation" title="Installation">
        <DocsProse>
          <p>Add a component by its URL:</p>
        </DocsProse>
        <InstallCommand args={`add ${REGISTRY_URL}/flowchart.json`} />
        <DocsProse>
          <p>
            Or add the registry to <code>components.json</code> once, then add
            components by name:
          </p>
        </DocsProse>
        <CodeBlock code={COMPONENTS_JSON} language="json" />
        <InstallCommand args="add @diagramcn/flowchart" />
      </DocsSection>

      <DocsSection id="components" title="Components">
        <DocsProse>
          <ul className="flex list-disc flex-col gap-2 ps-5">
            <li>
              <Link href="/docs/components/flowchart">Flowchart</Link>: Mermaid
              flowcharts with edge-following keys.
            </li>
            <li>
              <Link href="/docs/components/tree-chart">Tree and org chart</Link>
              : Mermaid text drawn as a tree with branches that open and close.
            </li>
          </ul>
        </DocsProse>
      </DocsSection>
    </article>
  );
}
