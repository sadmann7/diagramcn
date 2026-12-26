import mermaid, { type MermaidConfig } from "mermaid";

interface FlowchartDb {
  getVertices: () => Map<string, { img?: string }>;
  getClasses: () => Map<string, { styles: string[] }>;
}

export async function renderMermaid(
  code: string,
  theme: MermaidConfig["theme"],
) {
  mermaid.initialize({
    startOnLoad: false,
    suppressErrorRendering: true,
    theme,
    htmlLabels: true,
    securityLevel: "strict",
    secure: [
      ...Object.keys(mermaid.mermaidAPI.defaultConfig),
      "altFontFamily",
      "dompurifyConfig",
      "themeCSS",
    ],
    dompurifyConfig: {
      USE_PROFILES: { html: true, mathMl: true },
      FORBID_TAGS: ["img", "style"],
      FORBID_ATTR: ["background", "poster", "src", "srcset", "style"],
    },
    flowchart: {
      htmlLabels: true,
      curve: "basis",
      nodeSpacing: 50,
      rankSpacing: 50,
      padding: 15,
      useMaxWidth: true,
    },
    themeCSS: `
      .node {
        cursor: pointer;
        user-select: none;
      }
      .node rect,
      .node circle,
      .node polygon,
      .node path {
        fill: var(--canvas);
        stroke: var(--border);
        stroke-width: 2px;
        transition: stroke 0.3s ease;
      }
      .edgePath path {
        transition: stroke-width 0.3s ease, stroke 0.3s ease;
      }
      .node:hover rect,
      .node:hover circle,
      .node:hover polygon,
      .node:hover path {
        stroke: var(--ring);
      }
      .edgePath:hover path {
        stroke-width: 2px;
        stroke: var(--accent-foreground);
      }
      .cluster {
        cursor: pointer;
        user-select: none;
      }
      .cluster rect {
        stroke: var(--border);
        stroke-width: 2px;
        transition: stroke 0.3s ease;
      }
      .cluster:hover rect {
        stroke: oklch(62.3% 0.214 259.815);
      }
      .label {
        font-family: var(--font-sans);
        user-select: none;
      }
      .nodeLabel {
        color: var(--canvas-foreground);
      }
      .edgeLabel {
        user-select: none;
      }
      .katex {
        color: inherit;
      }
      div:has(> .katex) {
        display: flex;
        align-items: center;
        justify-content: center;
        white-space: nowrap;
      }
    `,
  });

  const { type, db } = await mermaid.mermaidAPI.getDiagramFromText(code);
  if (type !== "flowchart-v2") {
    throw new Error(`Unsupported diagram type: ${type}`);
  }

  const flowchart = db as unknown as FlowchartDb;
  const hasImage = [...flowchart.getVertices().values()].some(({ img }) => img);
  // SVG parsing decodes these in class styles, which can start a new rule.
  const hasEscapedStyle = [...flowchart.getClasses()].some(
    ([name, { styles }]) => /[&\\]/.test(name + styles.join("")),
  );
  if (hasImage || hasEscapedStyle) {
    throw new Error("Diagram may load outside content");
  }

  const { svg } = await mermaid.render(`mermaid-${crypto.randomUUID()}`, code);
  return svg;
}
