"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { fmtCompact } from "@/lib/api";
import type { KpiMetric } from "@/lib/insights/types";

export function DeltaBadge({
  metric,
  delta,
  className = "",
}: {
  metric?: KpiMetric;
  delta?: number;
  className?: string;
}) {
  const val = metric ? metric.delta : (delta ?? 0);
  const positive = val >= 0;
  const absDelta = fmtCompact(Math.abs(val));
  const tooltip = metric
    ? `${absDelta} ${positive ? "more" : "less"} than the usual ${fmtCompact(metric.usualMin)} – ${fmtCompact(metric.usualMax)}`
    : `${positive ? "+" : "-"}${absDelta} change`;

  return (
    <span className={`relative group inline-flex items-center gap-1 align-middle ${className}`} tabIndex={0}>
      <span
        className={`inline-flex items-center justify-center h-4 w-4 rounded-full ${
          positive ? "bg-[#22c55e]/20 text-[#22c55e]" : "bg-[#27272a] text-[#a1a1aa]"
        }`}
      >
        {positive ? <ArrowUp className="w-2.5 h-2.5" /> : <ArrowDown className="w-2.5 h-2.5" />}
      </span>
      <span className={`text-xs font-medium tabular-nums ${positive ? "text-[#22c55e]" : "text-[#a1a1aa]"}`}>
        {positive ? "+" : "-"}
        {absDelta}
      </span>
      <span
        role="tooltip"
        className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity absolute left-1/2 -translate-x-1/2 bottom-full mb-2 w-56 rounded-lg bg-[#18181b] border border-[#3f3f46] px-2.5 py-1.5 text-[11px] font-normal text-[#fafafa] shadow-xl z-30 text-center"
      >
        {tooltip}
      </span>
    </span>
  );
}
