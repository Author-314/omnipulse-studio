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
  ContentSubTab,
  DateRangePreset,
  InsightsDataBundle,
  ShortsDiscoveryFilter,
} from "@/lib/insights/types";

const SUB_TABS: { key: ContentSubTab; label: string }[] = [
  { key: "all", label: "All" },
  { key: "shorts", label: "Shorts" },
  { key: "posts", label: "Posts" },
];

const SHORTS_DISCOVERY_TABS: { key: ShortsDiscoveryFilter; label: string }[] = [
  { key: "overall", label: "Overall" },
  { key: "external", label: "External" },
  { key: "youtube_search", label: "YouTube Search" },
  { key: "suggested", label: "Suggested videos" },
];

export function ContentTab({
  data,
  range,
  onRangeChange,
  onOpenAdvanced,
}: {
  data: InsightsDataBundle;
  range: DateRangePreset;
  onRangeChange: (next: DateRangePreset) => void;
  onOpenAdvanced: (report: AdvancedReportId) => void;
}) {
  const [subTab, setSubTab] = useState<ContentSubTab>("all");
  const [discoveryFilter, setDiscoveryFilter] = useState<ShortsDiscoveryFilter>("overall");
  const c = data.content;

  return (
    <div className="space-y-6">
      {/* Format pill sub-tabs */}
      <div className="flex items-center gap-2">
        {SUB_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setSubTab(t.key)}
            className={`px-4 py-1.5 rounded-full text-xs font-medium transition ${
              subTab === t.key
                ? "bg-white text-black"
                : "bg-[#1f1f1f] text-neutral-300 hover:bg-[#2f2f2f] border border-white/10"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ALL SUB-TAB */}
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
                <div className="text-sm font-medium text-neutral-300">Views by format</div>
                <div className="text-2xl font-bold tabular-nums mt-1">
                  {fmtCompact(data.overview.views.value)}
                </div>
              </div>
              <div className="flex items-center gap-4 text-xs text-neutral-300">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#7e7bf6]" /> Shorts
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#38bdf8]" /> Videos
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-white" /> Posts
                </span>
              </div>
            </div>
            <TimeSeriesChart
              data={c.allViewsSeries}
              height={220}
              showMultiFormat
              showPublishBadges
              ariaLabel="Views grouped by format"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="studio-card p-5 space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <div className="font-semibold text-sm">New viewers</div>
                  <div className="text-xs text-neutral-400">Last 28 days</div>
                </div>
                <ProcessingClockHint days={2} />
              </div>
              <ProportionBar items={c.newViewersByFormat} />
            </div>

            <div className="studio-card p-5 space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <div className="font-semibold text-sm">Regular viewers</div>
                  <div className="text-xs text-neutral-400">Last 28 days</div>
                </div>
                <ProcessingClockHint days={2} />
              </div>
              <ProportionBar items={c.regularViewersByFormat} />
            </div>

            <div className="studio-card p-5 space-y-4">
              <div>
                <div className="font-semibold text-sm">Subscribers</div>
                <div className="text-xs text-neutral-400">Last 28 days</div>
              </div>
              <ProportionBar items={c.subscribersByFormat} />
            </div>

            <div className="studio-card p-5 space-y-4">
              <div>
                <div className="font-semibold text-sm">Typical views</div>
                <div className="text-xs text-neutral-400">First 28 days</div>
              </div>
              <div className="space-y-3">
                {c.typicalViewsByFormat.map((row) => (
                  <div key={row.label} className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-2 text-neutral-200">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ background: row.color }} />
                      {row.label}
                    </span>
                    <span className="tabular-nums font-medium">{fmtCompact(row.views)} views</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="studio-card p-5 space-y-3">
              <div>
                <div className="font-semibold text-sm">Viewers across formats</div>
                <div className="text-xs text-neutral-400">Returning viewers • Last 28 days</div>
              </div>
              {c.viewersAcrossFormatsEnoughData ? <div /> : <EmptyState />}
            </div>

            <button
              type="button"
              onClick={() => onOpenAdvanced("traffic_sources_28d")}
              className="studio-card-interactive p-5 text-left space-y-4"
            >
              <div>
                <div className="font-semibold text-sm">How viewers find your content</div>
                <div className="text-xs text-neutral-400">Views • Last 28 days</div>
              </div>
              <ProportionBar items={c.trafficSources} />
            </button>
          </div>
        </div>
      )}

      {/* SHORTS SUB-TAB */}
      {subTab === "shorts" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Key metrics</h2>
            <DateRangeControl
              value={range}
              onChange={onRangeChange}
              onOpenAdvanced={() => onOpenAdvanced("top_content_28d")}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
            <div className="studio-card p-5 lg:col-span-2 space-y-4">
              <div>
                <div className="text-sm text-neutral-300 font-medium">Views</div>
                <div className="flex items-baseline gap-2.5 mt-1">
                  <span className="text-3xl font-bold tabular-nums">{fmtCompact(c.shorts.views.value)}</span>
                  <DeltaBadge metric={c.shorts.views} />
                </div>
              </div>
              <TimeSeriesChart data={c.shorts.viewsSeries} height={220} showPublishBadges ariaLabel="Shorts views" />
            </div>

            <div className="space-y-3">
              {[
                { label: "Engaged views", metric: c.shorts.engagedViews },
                { label: "Likes", metric: c.shorts.likes },
                { label: "Subscribers", metric: c.shorts.subscribers, signed: true },
              ].map((card) => (
                <div key={card.label} className="studio-card p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-neutral-300">{card.label}</span>
                    <DeltaBadge metric={card.metric} />
                  </div>
                  <div className="text-xl font-bold tabular-nums">
                    {card.signed && card.metric.value >= 0 ? "+" : ""}
                    {fmtCompact(card.metric.value)}
                  </div>
                  <TimeSeriesChart data={card.metric.spark} height={54} compact />
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="studio-card p-5 space-y-4">
              <div>
                <div className="font-semibold text-sm">How viewers engaged</div>
                <div className="text-xs text-neutral-400">Last 28 days</div>
              </div>
              <ProportionBar items={c.shorts.stayedVsSwiped} />
            </div>

            <div className="studio-card p-5 space-y-4">
              <div>
                <div className="font-semibold text-sm">How viewers find your Shorts</div>
                <div className="text-xs text-neutral-400">Views • Last 28 days</div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {SHORTS_DISCOVERY_TABS.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setDiscoveryFilter(t.key)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium ${
                      discoveryFilter === t.key
                        ? "bg-white text-black"
                        : "bg-[#2a2a2a] text-neutral-300 hover:bg-[#353535]"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <ProportionBar items={c.shorts.discoveryByFilter[discoveryFilter]} mode="rows" />
            </div>

            <div className="studio-card p-5 space-y-3">
              <div>
                <div className="font-semibold text-sm">Top Shorts</div>
                <div className="text-xs text-neutral-400">Views • Last 28 days</div>
              </div>
              <div className="space-y-2.5">
                {c.shorts.topShorts.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onOpenAdvanced("top_content_28d")}
                    className="w-full flex items-center gap-3 text-left hover:bg-white/5 p-1 rounded-lg"
                  >
                    <div
                      className="h-9 w-12 rounded shrink-0"
                      style={{ background: `linear-gradient(135deg, ${item.thumbGradient[0]}, ${item.thumbGradient[1]})` }}
                    />
                    <span className="flex-1 min-w-0 text-xs text-neutral-200 truncate">{item.title}</span>
                    <span className="text-xs font-medium tabular-nums">{fmtCompact(item.views)}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* POSTS SUB-TAB */}
      {subTab === "posts" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Key metrics</h2>
            <DateRangeControl
              value={range}
              onChange={onRangeChange}
              onOpenAdvanced={() => onOpenAdvanced("top_content_28d")}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
            <div className="studio-card p-5 lg:col-span-2 space-y-4">
              <div>
                <div className="text-sm text-neutral-300 font-medium">Impressions</div>
                <div className="flex items-baseline gap-2.5 mt-1">
                  <span className="text-3xl font-bold tabular-nums">{fmtCompact(c.posts.impressions.value)}</span>
                  <DeltaBadge metric={c.posts.impressions} />
                </div>
              </div>
              <TimeSeriesChart data={c.posts.impressionsSeries} height={210} ariaLabel="Post impressions" />
            </div>

            <div className="space-y-3">
              {[
                { label: "Likes", metric: c.posts.likes },
                { label: "Subscribers", metric: c.posts.subscribers, signed: true },
              ].map((card) => (
                <div key={card.label} className="studio-card p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-neutral-300">{card.label}</span>
                    <DeltaBadge metric={card.metric} />
                  </div>
                  <div className="text-xl font-bold tabular-nums">
                    {card.signed && card.metric.value >= 0 ? "+" : ""}
                    {fmtCompact(card.metric.value)}
                  </div>
                  <TimeSeriesChart data={card.metric.spark} height={54} compact />
                </div>
              ))}
            </div>
          </div>

          <div className="studio-card p-5 space-y-3">
            <div>
              <div className="font-semibold text-sm">Top posts</div>
              <div className="text-xs text-neutral-400">Last 28 days</div>
            </div>
            {c.posts.topPosts.length ? <div /> : <EmptyState />}
          </div>
        </div>
      )}
    </div>
  );
}
