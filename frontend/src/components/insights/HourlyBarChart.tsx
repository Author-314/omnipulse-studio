"use client";

import { useState } from "react";
import { fmtCompact } from "@/lib/api";
import type { HourlyBar } from "@/lib/insights/types";

export function HourlyBarChart({
  bars,
  height = 84,
  color = "#fafafa",
}: {
  bars: HourlyBar[];
  height?: number;
  color?: string;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const max = Math.max(1, ...bars.map((b) => b.views));
  const active = hovered !== null ? bars[hovered] : null;

  return (
    <div className="relative" onMouseLeave={() => setHovered(null)}>
      <div className="flex items-end gap-2">
        <div className="flex-1 flex items-end gap-[2px]" style={{ height }}>
          {bars.map((bar, i) => {
            const pct = Math.max(8, Math.round((bar.views / max) * 100));
            const isActive = hovered === i;
            return (
              <button
                key={bar.index}
                type="button"
                aria-label={`${bar.rangeLabel}: ${bar.views} views`}
                onMouseEnter={() => setHovered(i)}
                onFocus={() => setHovered(i)}
                className="flex-1 h-full flex items-end focus:outline-none"
              >
                <span
                  className="w-full rounded-t-[2px] transition-opacity"
                  style={{
                    height: `${pct}%`,
                    background: isActive ? "#fafafa" : color,
                    opacity: hovered === null || isActive ? 0.9 : 0.35,
                  }}
                />
              </button>
            );
          })}
        </div>
        <div className="flex flex-col justify-between text-[10px] text-[#71717a] tabular-nums shrink-0 text-right" style={{ height }}>
          <span>{fmtCompact(max)}</span>
          <span>0</span>
        </div>
      </div>

      {active && (
        <div className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 rounded-md bg-[#18181b] border border-[#3f3f46] px-2.5 py-1.5 text-[11px] shadow-xl whitespace-nowrap z-20">
          <div className="text-[#a1a1aa]">{active.rangeLabel}</div>
          <div className="font-semibold text-[#fafafa] tabular-nums">{active.views.toLocaleString()} views</div>
        </div>
      )}
    </div>
  );
}

export function MiniSparkBars({ values, color = "#a1a1aa" }: { values: number[]; color?: string }) {
  const max = Math.max(1, ...values);
  return (
    <div className="flex items-end gap-[2px] h-6 w-24">
      {values.map((v, i) => (
        <span
          key={i}
          className="flex-1 rounded-t-[1px]"
          style={{ height: `${Math.max(12, Math.round((v / max) * 100))}%`, background: color, opacity: 0.85 }}
        />
      ))}
    </div>
  );
}
