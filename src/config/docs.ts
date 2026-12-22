export interface DocsNavItem {
  title: string;
  href: string;
}

export interface DocsNavSection {
  title: string;
  items: DocsNavItem[];
}

export const REGISTRY_URL = "https://diagramcn.com/r";

export const DOCS_NAV: DocsNavSection[] = [
  {
    title: "Getting started",
    items: [{ title: "Introduction", href: "/docs" }],
  },
  {
    title: "Components",
    items: [
      { title: "Flowchart", href: "/docs/components/flowchart" },
      { title: "Tree and org chart", href: "/docs/components/tree-chart" },
    ],
  },
];
