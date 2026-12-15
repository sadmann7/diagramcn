"use client";

import * as React from "react";

import { Flowchart } from "@/registry/default/ui/flowchart";

interface FlowchartPlaygroundProps {
  defaultChart: string;
}

export function FlowchartPlayground({
  defaultChart,
}: FlowchartPlaygroundProps) {
  const id = React.useId();
  const [chart, setChart] = React.useState(defaultChart);
  const deferredChart = React.useDeferredValue(chart);

  return (
    <div className="grid gap-4 rounded-xl border p-3 sm:p-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="order-last flex flex-col gap-2 lg:order-first">
        <label htmlFor={id} className="text-sm font-medium">
          Mermaid source
        </label>
        <textarea
          id={id}
          value={chart}
          onChange={(event) => setChart(event.target.value)}
          spellCheck={false}
          wrap="off"
          rows={10}
          className="min-h-48 w-full flex-1 resize-y rounded-md border bg-muted/30 p-3 font-mono text-xs leading-5 outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>
      <Flowchart chart={deferredChart} className="min-w-0" />
    </div>
  );
}
