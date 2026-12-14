import { ImageResponse } from "next/og";

import { SITE_NAME } from "@/lib/site";

const TAGLINE = "Update shadcn components without losing your edits";

export const alt = `${SITE_NAME} - ${TAGLINE}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 80,
        backgroundColor: "#09090b",
        color: "#fafafa",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: 56,
            height: 56,
            borderRadius: 12,
            border: "1px solid #3f3f46",
            backgroundColor: "#18181b",
          }}
        >
          <svg
            width="32"
            height="32"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#fafafa"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="16" y="16" width="6" height="6" rx="1" />
            <rect x="2" y="16" width="6" height="6" rx="1" />
            <rect x="9" y="2" width="6" height="6" rx="1" />
            <path d="M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3" />
            <path d="M12 12V8" />
          </svg>
        </div>
        <div style={{ fontSize: 32, color: "#a1a1aa" }}>diagramcn.com</div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        <div style={{ fontSize: 120, letterSpacing: "-0.05em", lineHeight: 1 }}>
          {SITE_NAME}
        </div>
        <div
          style={{ fontSize: 48, color: "#a1a1aa", letterSpacing: "-0.02em" }}
        >
          {TAGLINE}
        </div>
      </div>
    </div>,
    size,
  );
}
