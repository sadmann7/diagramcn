import type { Metadata } from "next";

import { inspectRegistry } from "@/lib/registry/inspect";
import { parseAddInput } from "@/lib/registry/specifier";
import { getShadcnStyle } from "@/lib/registry/styles";
import { getParam, type PageSearchParams } from "@/lib/search-params";
import { isTrackingEnabled } from "@/lib/tracking/track";

import { CanvasBuilder } from "../components/canvas-builder";

interface CanvasPageProps {
  searchParams: PageSearchParams<"q" | "style">;
}

export async function generateMetadata({
  searchParams,
}: CanvasPageProps): Promise<Metadata> {
  const q = getParam((await searchParams).q) ?? "";
  const specifiers = parseAddInput(q);
  if (specifiers.length === 0) return { title: "Canvas" };

  return {
    title: `Canvas: ${specifiers.join(" + ")}`,
    description: `${specifiers.length} shadcn registry items, how they fit together, and one command to install them.`,
  };
}

export default async function CanvasPage({ searchParams }: CanvasPageProps) {
  const params = await searchParams;
  const q = getParam(params.q) ?? "";
  const shadcnStyle = getShadcnStyle(getParam(params.style));
  const result = q ? await inspectRegistry(q, shadcnStyle) : null;

  return (
    <CanvasBuilder
      specifiers={result?.specifiers ?? []}
      result={result}
      shadcnStyle={shadcnStyle}
      canSave={isTrackingEnabled}
    />
  );
}
