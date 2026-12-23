"use client";

import { useState } from "react";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import type { DateRangePreset } from "@/lib/insights/types";

const PRIMARY_PRESETS: { key: DateRangePreset; label: string }[] = [
  { key: "7d", label: "7 days" },
  { key: "28d", label: "28 days" },
  { key: "90d", label: "90 days" },
];

const MORE_PRESETS: { key: DateRangePreset; label: string }[] = [
  { key: "365d", label: "365 days" },
  { key: "lifetime", label: "Lifetime" },
  { key: "year_2026", label: "2026" },
  { key: "year_2025", label: "2025" },
  { key: "month_2026_11", label: "November 2026" },
  { key: "month_2026_10", label: "October 2026" },
  { key: "month_2026_09", label: "September 2026" },
];

export function DateRangeControl({
  value,
  subtitle,
  onChange,
  onOpenAdvanced,
}: {
  value: DateRangePreset;
  subtitle?: string;
  onChange: (next: DateRangePreset) => void;
  onOpenAdvanced?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const moreMatch = MORE_PRESETS.find((p) => p.key === value);

  return (
    <div className="flex flex-wrap items-center gap-1.5 relative">
      {subtitle && <span className="text-xs text-[#71717a] mr-1 hidden sm:inline">{subtitle}</span>}
      {PRIMARY_PRESETS.map((p) => {
        const active = value === p.key;
        return (
          <button
            key={p.key}
            type="button"
            onClick={() => {
              onChange(p.key);
              setOpen(false);
            }}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors border ${
              active
                ? "bg-[#fafafa] text-[#09090b] border-[#fafafa]"
                : "bg-[#111113] text-[#a1a1aa] hover:text-[#fafafa] hover:bg-[#18181b] border-[#27272a]"
            }`}
          >
            {p.label}
          </button>
        );
      })}

      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-medium transition-colors border ${
            moreMatch
              ? "bg-[#fafafa] text-[#09090b] border-[#fafafa]"
              : "bg-[#111113] text-[#a1a1aa] hover:text-[#fafafa] hover:bg-[#18181b] border-[#27272a]"
          }`}
        >
          {moreMatch ? moreMatch.label : "More"}
          <ChevronDown className="w-3.5 h-3.5" />
        </button>

        {open && (
          <div className="absolute right-0 mt-2 w-48 rounded-lg bg-[#111113] border border-[#27272a] shadow-xl py-1 z-30">
            {MORE_PRESETS.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => {
                  onChange(p.key);
                  setOpen(false);
                }}
                className={`w-full text-left px-3 py-1.5 text-xs hover:bg-[#18181b] ${
                  value === p.key ? "text-[#fafafa] font-medium bg-[#18181b]" : "text-[#a1a1aa]"
                }`}
              >
                {p.label}
              </button>
            ))}
            {onOpenAdvanced && (
              <>
                <div className="my-1 border-t border-[#27272a]" />
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenAdvanced();
                  }}
                  className="w-full text-left px-3 py-1.5 text-xs text-[#fafafa] hover:bg-[#18181b] inline-flex items-center gap-2"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#a1a1aa]" />
                  Advanced mode
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
