"use client";

import * as React from "react";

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
  const { registryMermaid, registryData, isPending } = useRegistry();
  const [isJsonDiagram, setIsJsonDiagram] = React.useState(false);

  if (!registryMermaid || !registryData) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 pt-40">
        <h1 className="max-w-lg text-center text-2xl font-semibold tracking-tighter text-pretty sm:text-3xl md:text-5xl">
          Type a shadcn/ui registry command or url
        </h1>
        <RegistryInput />
      </div>
    );
  }

  return (
    <div className="relative h-[calc(100svh-60px)] px-4 sm:px-6">
      <Tooltip delayDuration={700}>
        <label className="absolute bottom-4 left-4 z-50 flex w-fit cursor-pointer items-center gap-2 rounded-sm border bg-background p-2 text-xs select-none sm:-top-12 sm:right-24 sm:bottom-auto sm:left-auto">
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
          side="bottom"
          sideOffset={8}
          className="w-[210px] rounded-sm border bg-background text-balance text-accent-foreground [&>span]:hidden"
        >
          <p>Toggle between Mermaid diagram and JSON diagram view</p>
        </TooltipContent>
      </Tooltip>
      {isJsonDiagram ? (
        <Diagram />
      ) : (
        <MermaidDiagram
          code={registryMermaid}
          registryData={registryData}
          isPending={isPending}
        />
      )}
    </div>
  );
}
