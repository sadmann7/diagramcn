"use client";

import { CodeBlock } from "@/components/code-block";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const RUNNERS = {
  pnpm: "pnpm dlx",
  npm: "npx",
  yarn: "yarn dlx",
  bun: "bunx --bun",
} as const;

interface InstallCommandProps {
  args: string;
}

export function InstallCommand({ args }: InstallCommandProps) {
  return (
    <Tabs
      defaultValue="pnpm"
      className="gap-0 overflow-hidden rounded-lg border"
    >
      <TabsList
        aria-label="Package manager"
        className="h-10 w-full justify-start rounded-none border-b bg-muted/50 px-2"
      >
        {Object.keys(RUNNERS).map((manager) => (
          <TabsTrigger key={manager} value={manager} className="flex-none px-3">
            {manager}
          </TabsTrigger>
        ))}
      </TabsList>
      {Object.entries(RUNNERS).map(([manager, runner]) => (
        <TabsContent key={manager} value={manager} className="relative">
          <CodeBlock
            code={`${runner} shadcn@latest ${args}`}
            language="bash"
            isCommand
            style={{ borderRadius: 0, padding: "0.875rem 3rem 0.875rem 1rem" }}
          />
        </TabsContent>
      ))}
    </Tabs>
  );
}
