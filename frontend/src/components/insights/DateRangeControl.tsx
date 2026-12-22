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
  onChange,
  onOpenAdvanced,
}: {
  value: DateRangePreset;
  onChange: (next: DateRangePreset) => void;
  onOpenAdvanced: () => void;
}) {
  const [open, setOpen] = useState(false);
  const moreMatch = MORE_PRESETS.find((p) => p.key === value);

  return (
    <div className="flex flex-wrap items-center gap-1.5 relative">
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
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition ${
              active
                ? "bg-white text-black"
                : "bg-[#1f1f1f] text-neutral-300 hover:bg-[#2f2f2f] border border-white/10"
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
          className={`inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-xs font-medium transition ${
            moreMatch
              ? "bg-white text-black"
              : "bg-[#1f1f1f] text-neutral-300 hover:bg-[#2f2f2f] border border-white/10"
          }`}
        >
          {moreMatch ? moreMatch.label : "More"}
          <ChevronDown className="w-3.5 h-3.5" />
        </button>

        {open && (
          <div className="absolute right-0 mt-2 w-48 rounded-2xl bg-[#1f1f1f] border border-white/15 shadow-2xl py-1.5 z-30">
            {MORE_PRESETS.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => {
                  onChange(p.key);
                  setOpen(false);
                }}
                className={`w-full text-left px-3.5 py-2 text-xs hover:bg-[#2f2f2f] ${
                  value === p.key ? "text-white font-semibold bg-white/5" : "text-neutral-300"
                }`}
              >
                {p.label}
              </button>
            ))}
            <div className="my-1 border-t border-white/10" />
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenAdvanced();
              }}
              className="w-full text-left px-3.5 py-2 text-xs text-[#b8b6ff] hover:bg-[#2f2f2f] inline-flex items-center gap-2"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Advanced mode
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
