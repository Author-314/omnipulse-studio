"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { fmtCompact } from "@/lib/api";
import type { KpiMetric } from "@/lib/insights/types";

export function DeltaBadge({ metric }: { metric: KpiMetric }) {
  const positive = metric.delta >= 0;
  const absDelta = fmtCompact(Math.abs(metric.delta));
  const minText = fmtCompact(metric.usualMin);
  const maxText = fmtCompact(metric.usualMax);
  const tooltip = `${absDelta} ${positive ? "more" : "less"} than the usual ${minText} – ${maxText}`;

  return (
    <span className="relative group inline-flex items-center gap-1 align-middle" tabIndex={0}>
      <span
        className={`inline-flex items-center justify-center h-4 w-4 rounded-full ${
          positive ? "bg-emerald-500/20 text-emerald-400" : "bg-neutral-700 text-neutral-300"
        }`}
      >
        {positive ? <ArrowUp className="w-2.5 h-2.5" /> : <ArrowDown className="w-2.5 h-2.5" />}
      </span>
      <span className={`text-xs font-medium tabular-nums ${positive ? "text-emerald-400" : "text-neutral-400"}`}>
        {positive ? "+" : "-"}
        {absDelta}
      </span>
      <span
        role="tooltip"
        className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity absolute left-1/2 -translate-x-1/2 bottom-full mb-2 w-56 rounded-lg bg-[#0a0a0a] border border-white/15 px-2.5 py-1.5 text-[11px] font-normal text-neutral-200 shadow-xl z-30 text-center"
      >
        {tooltip}
      </span>
    </span>
  );
}
