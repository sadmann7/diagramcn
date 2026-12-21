"use client";

import * as React from "react";

import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useRegistry } from "@/hooks/use-registry";

import { RegistryInput } from "../../components/registry-input";
import { Diagram } from "./diagram";
import { MermaidDiagram } from "./mermaid-diagram";

export function Registry() {
  const { registryMermaid, registryData, isPending, onRetry, onMermaidRender } =
    useRegistry();
  const [isJsonDiagram, setIsJsonDiagram] = React.useState(false);

  if (!registryData && isPending) {
    return (
      <p role="status" className="pt-40 text-center">
        Loading registry…
      </p>
    );
  }

  if (!registryData) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 pt-40">
        <h1 className="max-w-lg text-center text-2xl font-semibold tracking-tighter text-pretty sm:text-3xl md:text-5xl">
          Type a shadcn/ui registry command or url
        </h1>
        <RegistryInput />
      </div>
    );
  }

  if (!registryMermaid) {
    return (
      <div className="flex h-[calc(100svh-60px)] flex-col px-4 sm:px-6">
        <div className="flex items-center justify-center gap-3 py-3 text-sm">
          <p role="status">
            {isPending
              ? "Generating Mermaid diagram…"
              : "Mermaid diagram unavailable. Showing the JSON diagram."}
          </p>
          <Button
            variant="outline"
            size="sm"
            aria-disabled={isPending}
            className="aria-disabled:opacity-50"
            onClick={isPending ? undefined : onRetry}
          >
            Retry
          </Button>
        </div>
        <div className="min-h-0 flex-1">
          <Diagram />
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-[calc(100svh-60px)] px-4 sm:px-6">
      <Tooltip delayDuration={700}>
        <label className="absolute bottom-24 left-4 z-50 flex w-fit cursor-pointer items-center gap-2 rounded-sm border bg-background p-2 text-xs select-none sm:-top-12 sm:right-24 sm:bottom-auto sm:left-auto sm:flex-row-reverse">
          JSON mode
          <TooltipTrigger asChild>
            <Switch
              checked={isJsonDiagram}
              data-state={isJsonDiagram ? "checked" : "unchecked"}
              onCheckedChange={setIsJsonDiagram}
              className="bg-accent"
            />
          </TooltipTrigger>
        </label>
        <TooltipContent
          side="left"
          sideOffset={8}
          className="w-40 rounded-sm border bg-background text-balance text-accent-foreground [&>span]:hidden"
        >
          <p>Switch between Mermaid and JSON diagrams</p>
        </TooltipContent>
      </Tooltip>
      {isJsonDiagram ? (
        <Diagram />
      ) : (
        <MermaidDiagram
          code={registryMermaid}
          registryData={registryData}
          onMermaidRender={onMermaidRender}
        />
      )}
    </div>
  );
}
