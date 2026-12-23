"use client";

import { useState } from "react";
import { fmtCompact } from "@/lib/api";
import { DateRangeControl } from "./DateRangeControl";
import { DeltaBadge } from "./DeltaBadge";
import { EmptyState } from "./EmptyState";
import { ProportionBar } from "./ProportionBar";
import { ProcessingClockHint, TimeSeriesChart } from "./TimeSeriesChart";
import type {
  AdvancedReportId,
  DateRangePreset,
  InsightsDataBundle,
  VideoSummaryItem,
} from "@/lib/insights/types";

const SUB_TABS: { key: "all" | "shorts"; label: string }[] = [
  { key: "all", label: "All" },
  { key: "shorts", label: "Shorts" },
];

interface ContentTabProps {
  data: InsightsDataBundle;
  range: DateRangePreset;
  onRangeChange: (next: DateRangePreset) => void;
  onOpenAdvanced: (report: AdvancedReportId) => void;
  onSelectVideo?: (video: VideoSummaryItem) => void;
}

function VideoThumb({ item }: { item: VideoSummaryItem }) {
  const [imgFailed, setImgFailed] = useState(false);
  return (
    <div
      className="relative w-14 h-9 rounded-md shrink-0 overflow-hidden bg-[#111522] ring-1 ring-white/10"
      style={{ background: `linear-gradient(135deg, ${item.thumbGradient[0]}, ${item.thumbGradient[1]})` }}
    >
      {item.thumbnailUrl && !imgFailed && (
        <img
          src={item.thumbnailUrl}
          alt={item.title}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
      )}
      {item.durationLabel && item.durationLabel !== "0:00" && (
        <span className="absolute bottom-0.5 right-0.5 px-1 py-0.5 rounded bg-black/80 text-[9px] font-mono-num text-white leading-none">
          {item.durationLabel}
        </span>
      )}
    </div>
  );
}

export function ContentTab({ data, range, onRangeChange, onOpenAdvanced, onSelectVideo }: ContentTabProps) {
  const [subTab, setSubTab] = useState<"all" | "shorts">("all");
  const c = data.content;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 border-b border-white/10 pb-3">
        {SUB_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setSubTab(t.key)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition ${
              subTab === t.key
                ? "bg-white text-[#06070a]"
                : "bg-white/[0.05] text-slate-300 hover:bg-white/[0.1]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === "all" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Key metrics</h2>
            <DateRangeControl
              value={range}
              onChange={onRangeChange}
              onOpenAdvanced={() => onOpenAdvanced("top_content_28d")}
            />
          </div>

          <div className="studio-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-semibold text-sm">Views across formats</div>
                <div className="text-xs text-slate-400">
                  {data.rangeLabel} • {data.rangeDatesSubtitle}
                </div>
              </div>
              <div className="flex items-center gap-4 text-xs text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#7e7bf6]" /> Shorts
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#38bdf8]" /> Videos
                </span>
              </div>
            </div>
            <TimeSeriesChart
              data={c.allViewsSeries}
              height={240}
              showPublishBadges
              ariaLabel="Views grouped by format"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="studio-card p-5 space-y-4">
              <div>
                <div className="font-semibold text-sm">Typical views</div>
                <div className="text-xs text-slate-400">Average per upload by format</div>
              </div>
              {c.typicalViewsByFormat.length ? (
                <div className="space-y-3">
                  {c.typicalViewsByFormat.map((row) => (
                    <div key={row.label} className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-2 text-slate-200">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ background: row.color }} />
                        {row.label}
                      </span>
                      <span className="font-mono-num font-medium">{fmtCompact(row.views)} views</span>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState />
              )}
            </div>

            <button
              type="button"
              onClick={() => onOpenAdvanced("traffic_sources_28d")}
              className="studio-card-interactive p-5 text-left space-y-4"
            >
              <div>
                <div className="font-semibold text-sm">How viewers find your content</div>
                <div className="text-xs text-slate-400">Views • {data.rangeLabel}</div>
              </div>
              {c.trafficSources.length ? <ProportionBar items={c.trafficSources} /> : <EmptyState />}
            </button>
          </div>

          <div className="studio-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="font-semibold text-sm">
                  All videos &amp; reels ({(c.allVideos || []).length})
                </div>
                <div className="text-xs text-slate-400">
                  Click any video or reel to open its own video insights
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenAdvanced("top_content_28d")}
                className="text-xs text-[#c4b5fd] hover:underline"
              >
                Table view
              </button>
            </div>
            {(c.allVideos || []).length > 0 ? (
              <div className="divide-y divide-white/[0.06]">
                {(c.allVideos || []).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectVideo?.(item)}
                    className="w-full flex items-center justify-between gap-3 py-2.5 px-2 -mx-2 rounded-xl text-left hover:bg-white/[0.05] transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <VideoThumb item={item} />
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-white truncate">{item.title}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {item.publishedAt} • {fmtCompact(item.likes)} likes
                          {typeof item.comments === "number" ? ` • ${fmtCompact(item.comments)} comments` : ""}
                          {item.watchHours > 0 ? ` • ${item.watchHours}h watch` : ""}
                          {item.reach ? ` • ${fmtCompact(item.reach)} reach` : ""}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-xs font-mono-num font-semibold text-white">
                        {fmtCompact(item.views)} views
                      </span>
                      <span className="text-[11px] text-[#c4b5fd] hidden sm:inline">Insights →</span>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <EmptyState />
            )}
          </div>
        </div>
      )}

      {subTab === "shorts" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Shorts performance</h2>
            <DateRangeControl
              value={range}
              onChange={onRangeChange}
              onOpenAdvanced={() => onOpenAdvanced("top_content_28d")}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="studio-card p-5">
              <div className="flex items-start justify-between">
                <span className="text-xs text-slate-400">Shorts views</span>
                <ProcessingClockHint days={2} />
              </div>
              <div className="text-2xl font-bold font-mono-num mt-1">{fmtCompact(c.shorts.views.value)}</div>
              <div className="mt-1.5">
                <DeltaBadge metric={c.shorts.views} />
              </div>
            </div>

            <div className="studio-card p-5">
              <div className="text-xs text-slate-400">Engaged views</div>
              <div className="text-2xl font-bold font-mono-num mt-1">{fmtCompact(c.shorts.engagedViews.value)}</div>
              <div className="text-xs text-slate-400 mt-1.5">Across recent Shorts</div>
            </div>

            <div className="studio-card p-5">
              <div className="text-xs text-slate-400">Total Likes</div>
              <div className="text-2xl font-bold font-mono-num mt-1">{fmtCompact(c.shorts.likes.value)}</div>
              <div className="text-xs text-slate-400 mt-1.5">Across recent Shorts</div>
            </div>
          </div>

          <div className="studio-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-semibold text-sm">Top Shorts</div>
                <div className="text-xs text-slate-400">Views • {data.rangeLabel}</div>
              </div>
              <button
                type="button"
                onClick={() => onOpenAdvanced("top_content_28d")}
                className="text-xs text-[#c4b5fd] hover:underline"
              >
                See more
              </button>
            </div>
            {c.shorts.topShorts.length > 0 ? (
              <div className="space-y-2.5">
                {c.shorts.topShorts.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectVideo?.(item)}
                    className="w-full text-left flex items-center justify-between gap-3 rounded-xl px-2.5 py-2 hover:bg-white/[0.06] transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <VideoThumb item={item} />
                      <div className="min-w-0">
                        <div className="text-xs font-medium truncate">{item.title}</div>
                        <div className="text-[11px] text-slate-400">
                          {item.publishedAt} • {fmtCompact(item.likes)} likes
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="text-xs font-mono-num font-semibold">
                        {fmtCompact(item.views)}
                      </span>
                      <span className="text-[11px] text-[#c4b5fd] hidden sm:inline">Insights →</span>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <EmptyState />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
