"use client";

import * as React from "react";

import { parseFlowchart } from "@/registry/default/lib/flowchart-parser";
import { Flowchart } from "@/registry/default/ui/flowchart";

interface FlowchartPlaygroundProps {
  defaultChart: string;
}

export function FlowchartPlayground({
  defaultChart,
}: FlowchartPlaygroundProps) {
  const id = React.useId();
  const chartId = `${id}-chart`;
  const [chart, setChart] = React.useState(defaultChart);
  const deferredChart = React.useDeferredValue(chart);
  const isInvalid = parseFlowchart(deferredChart).errors.length > 0;

  return (
    <div className="grid items-start gap-4 rounded-xl border p-3 sm:p-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="flex flex-col gap-2">
        <label htmlFor={id} className="text-sm font-medium">
          Mermaid source
        </label>
        <textarea
          id={id}
          value={chart}
          onChange={(event) => setChart(event.target.value)}
          aria-invalid={isInvalid}
          aria-describedby={isInvalid ? chartId : undefined}
          spellCheck={false}
          rows={10}
          className="w-full resize-y rounded-md border bg-muted/30 p-3 font-mono text-xs leading-5 outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive/60"
        />
      </div>
      <Flowchart id={chartId} chart={deferredChart} className="min-w-0" />
    </div>
  );
}
