"use client";

import type { SegmentItem } from "@/lib/insights/types";

export function ProportionBar({
  items,
  mode = "stacked",
}: {
  items: SegmentItem[];
  mode?: "stacked" | "rows";
}) {
  const total = items.reduce((s, i) => s + i.pct, 0) || 100;

  if (mode === "rows") {
    return (
      <div className="space-y-3">
        {items.map((item) => (
          <div key={item.key} className="space-y-1">
            <div className="flex items-center justify-between text-xs gap-2">
              <span className="text-neutral-200 truncate">{item.label}</span>
              <span className="tabular-nums text-neutral-300 shrink-0">
                {item.pct.toFixed(1)}%
                {item.note && <span className="ml-1.5 text-[11px] text-neutral-400">({item.note})</span>}
              </span>
            </div>
            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${Math.min(100, Math.max(2, item.pct))}%`, background: item.color }}
              />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="h-3 rounded-full overflow-hidden flex gap-0.5 bg-white/5">
        {items.map((item) => (
          <div
            key={item.key}
            title={`${item.label}: ${item.pct.toFixed(1)}%`}
            style={{
              width: `${(item.pct / total) * 100}%`,
              background: item.color,
            }}
            className="h-full first:rounded-l-full last:rounded-r-full transition-all"
          />
        ))}
      </div>

      <div className="space-y-2">
        {items.map((item) => (
          <div key={item.key} className="flex items-center justify-between text-xs gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: item.color }} />
              <span className="text-neutral-200 truncate">{item.label}</span>
              {item.note && <span className="text-[11px] text-neutral-400 shrink-0">· {item.note}</span>}
            </div>
            <span className="tabular-nums font-medium text-white shrink-0">{item.pct.toFixed(1)}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}
