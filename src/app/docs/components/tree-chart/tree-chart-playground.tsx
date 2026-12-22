"use client";

import * as React from "react";

import { parseTreeChart } from "@/registry/default/lib/tree-chart-parser";
import { OrgChart } from "@/registry/default/ui/tree-chart";

interface TreeChartPlaygroundProps {
  defaultChart: string;
  images: Record<string, string>;
}

export function TreeChartPlayground({
  defaultChart,
  images,
}: TreeChartPlaygroundProps) {
  const id = React.useId();
  const chartId = `${id}-chart`;
  const [chart, setChart] = React.useState(defaultChart);
  const deferredChart = React.useDeferredValue(chart);
  const isInvalid = parseTreeChart(deferredChart).errors.length > 0;

  return (
    <div className="flex flex-col gap-4 rounded-xl border p-3 sm:p-4">
      <OrgChart
        id={chartId}
        chart={deferredChart}
        images={images}
        className="min-w-0"
      />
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
    </div>
  );
}
