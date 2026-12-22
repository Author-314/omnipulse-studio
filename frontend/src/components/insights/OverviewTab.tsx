"use client";

import { ChevronRight } from "lucide-react";
import { fmtCompact } from "@/lib/api";
import { DateRangeControl } from "./DateRangeControl";
import { DeltaBadge } from "./DeltaBadge";
import { EmptyState } from "./EmptyState";
import { HourlyBarChart } from "./HourlyBarChart";
import { ProportionBar } from "./ProportionBar";
import { ProcessingClockHint, TimeSeriesChart } from "./TimeSeriesChart";
import type {
  AdvancedReportId,
  DateRangePreset,
  InsightsDataBundle,
  InsightsTabKey,
} from "@/lib/insights/types";

export function OverviewTab({
  data,
  live48hOffset,
  liveSubOffset,
  range,
  onRangeChange,
  onOpenAdvanced,
  onNavigateTab,
}: {
  data: InsightsDataBundle;
  live48hOffset: number;
  liveSubOffset: number;
  range: DateRangePreset;
  onRangeChange: (next: DateRangePreset) => void;
  onOpenAdvanced: (report: AdvancedReportId, metric?: string) => void;
  onNavigateTab: (tab: InsightsTabKey) => void;
}) {
  const ov = data.overview;

  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Key metrics</h2>
          <DateRangeControl
            value={range}
            onChange={onRangeChange}
            onOpenAdvanced={() => onOpenAdvanced("top_content_28d")}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          <div className="lg:col-span-2 space-y-4">
            <div
              role="button"
              tabIndex={0}
              onClick={() => onOpenAdvanced("top_content_28d", "views")}
              onKeyDown={(e) => e.key === "Enter" && onOpenAdvanced("top_content_28d", "views")}
              className="studio-card-interactive p-5 cursor-pointer space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-sm text-neutral-300 font-medium">Views</div>
                  <div className="flex items-baseline gap-2.5 mt-1">
                    <span className="text-3xl font-bold tabular-nums">{fmtCompact(ov.views.value)}</span>
                    <DeltaBadge metric={ov.views} />
                  </div>
                </div>
                <span className="text-xs text-neutral-400">{data.rangeLabel}</span>
              </div>
              <div onClick={(e) => e.stopPropagation()}>
                <TimeSeriesChart
                  data={ov.viewsSeries}
                  height={200}
                  showPublishBadges
                  ariaLabel="Channel views over selected period"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => onOpenAdvanced("top_content_28d", "watchHours")}
                className="studio-card-interactive p-5 text-left"
              >
                <div className="text-sm text-neutral-300 font-medium">Watch time (hours)</div>
                <div className="flex items-baseline gap-2.5 mt-2">
                  <span className="text-2xl font-bold tabular-nums">{fmtCompact(ov.watchTimeHours.value)}</span>
                  <DeltaBadge metric={ov.watchTimeHours} />
                </div>
                <div className="text-xs text-neutral-400 mt-1.5">{data.rangeDatesSubtitle}</div>
              </button>

              <button
                type="button"
                onClick={() => onOpenAdvanced("top_content_28d", "subscribers")}
                className="studio-card-interactive p-5 text-left"
              >
                <div className="text-sm text-neutral-300 font-medium">Subscribers</div>
                <div className="flex items-baseline gap-2.5 mt-2">
                  <span className="text-2xl font-bold tabular-nums">
                    {ov.subscribers.value >= 0 ? "+" : ""}
                    {fmtCompact(ov.subscribers.value)}
                  </span>
                  <DeltaBadge metric={ov.subscribers} />
                </div>
                <div className="text-xs text-neutral-400 mt-1.5">{data.rangeDatesSubtitle}</div>
              </button>
            </div>
          </div>

          <div className="space-y-4">
            <div
              role="button"
              tabIndex={0}
              onClick={() => onOpenAdvanced("realtime_performance")}
              onKeyDown={(e) => e.key === "Enter" && onOpenAdvanced("realtime_performance")}
              className="studio-card-interactive p-5 cursor-pointer space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="text-sm font-medium text-neutral-200">48 hour views</div>
                <span className="inline-flex items-center gap-1.5 text-[11px] text-sky-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-sky-400 animate-pulse" />
                  Updating live
                </span>
              </div>
              <div className="text-2xl font-bold tabular-nums">
                {(ov.realtime48hTotal + live48hOffset).toLocaleString("en-US")}
              </div>
              <div onClick={(e) => e.stopPropagation()}>
                <HourlyBarChart bars={ov.realtime48hBars} height={74} />
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenAdvanced("live_subscriber_count")}
              className="studio-card-interactive p-5 w-full text-left flex items-center justify-between"
            >
              <div>
                <div className="text-sm text-neutral-300 font-medium">Total subscribers</div>
                <div className="text-2xl font-bold tabular-nums mt-1">
                  {(data.channel.totalSubscribers + liveSubOffset).toLocaleString("en-US")}
                </div>
              </div>
              <span className="text-xs text-[#b8b6ff]">See live count</span>
            </button>

            <div
              role="button"
              tabIndex={0}
              onClick={() => onOpenAdvanced("realtime_performance")}
              onKeyDown={(e) => e.key === "Enter" && onOpenAdvanced("realtime_performance")}
              className="studio-card-interactive p-5 cursor-pointer space-y-3"
            >
              <div className="text-sm font-medium text-neutral-200">Watched right now</div>
              <div className="space-y-2.5">
                {ov.watchedRightNow.map((item) => (
                  <div key={item.id} className="flex items-center gap-3">
                    <div
                      className="h-9 w-16 rounded-md shrink-0"
                      style={{ background: `linear-gradient(135deg, ${item.thumbGradient[0]}, ${item.thumbGradient[1]})` }}
                    />
                    <div className="flex-1 min-w-0 text-xs text-neutral-200 truncate">{item.title}</div>
                    <div className="text-xs font-medium tabular-nums text-white shrink-0">
                      {fmtCompact(item.live48hViews)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => onNavigateTab("hub_content")}
            className="text-lg font-semibold hover:text-[#b8b6ff] inline-flex items-center gap-1"
          >
            Content <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab("hub_content")}
            className="px-3.5 py-1.5 rounded-full text-xs font-medium bg-[#1f1f1f] hover:bg-[#2f2f2f] border border-white/10"
          >
            View all
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="studio-card-interactive p-5 space-y-3">
            <div>
              <div className="font-semibold text-sm">Recent video performance</div>
              <div className="text-xs text-neutral-400">{ov.recentVideo.windowLabel}</div>
            </div>
            <button
              type="button"
              onClick={() => onOpenAdvanced("first_24h_performance")}
              className="flex items-center gap-3 w-full text-left group"
            >
              <div
                className="h-12 w-20 rounded-lg shrink-0"
                style={{
                  background: `linear-gradient(135deg, ${ov.recentVideo.thumbGradient[0]}, ${ov.recentVideo.thumbGradient[1]})`,
                }}
              />
              <span className="text-xs font-medium text-neutral-200 group-hover:underline line-clamp-2">
                {ov.recentVideo.title}
              </span>
            </button>
            <div className="space-y-2 pt-2 border-t border-white/10 text-xs">
              <div className="flex justify-between">
                <span className="text-neutral-400">Views</span>
                <span className="tabular-nums font-medium">{fmtCompact(ov.recentVideo.views)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-400">Average percentage viewed</span>
                <span className="tabular-nums font-medium">{ov.recentVideo.avgViewPct}%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-400">Likes</span>
                <span className="tabular-nums font-medium">{fmtCompact(ov.recentVideo.likes)}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onOpenAdvanced("top_content_28d")}
            className="studio-card-interactive p-5 text-left space-y-3"
          >
            <div>
              <div className="font-semibold text-sm">Top content</div>
              <div className="text-xs text-neutral-400">Views • Last 28 days</div>
            </div>
            <div className="space-y-2.5">
              {ov.topContent28d.map((item) => (
                <div key={item.id} className="flex items-center gap-3">
                  <div
                    className="h-9 w-16 rounded-md shrink-0"
                    style={{ background: `linear-gradient(135deg, ${item.thumbGradient[0]}, ${item.thumbGradient[1]})` }}
                  />
                  <div className="flex-1 min-w-0 text-xs text-neutral-200 truncate">{item.title}</div>
                  <div className="text-xs font-medium tabular-nums shrink-0">{fmtCompact(item.views)}</div>
                </div>
              ))}
            </div>
          </button>

          <button
            type="button"
            onClick={() => onOpenAdvanced("traffic_sources_28d")}
            className="studio-card-interactive p-5 text-left space-y-3"
          >
            <div>
              <div className="font-semibold text-sm">How viewers find your content</div>
              <div className="text-xs text-neutral-400">Views • Last 28 days</div>
            </div>
            {ov.howViewersFind.length ? (
              <ProportionBar items={ov.howViewersFind} />
            ) : (
              <EmptyState />
            )}
          </button>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => onNavigateTab("hub_audience")}
            className="text-lg font-semibold hover:text-[#b8b6ff] inline-flex items-center gap-1"
          >
            Audience <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab("hub_audience")}
            className="px-3.5 py-1.5 rounded-full text-xs font-medium bg-[#1f1f1f] hover:bg-[#2f2f2f] border border-white/10"
          >
            View all
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div
            role="button"
            tabIndex={0}
            onClick={() => onNavigateTab("hub_audience")}
            onKeyDown={(e) => e.key === "Enter" && onNavigateTab("hub_audience")}
            className="studio-card-interactive p-5 cursor-pointer space-y-3"
          >
            <div className="flex items-start justify-between">
              <div>
                <div className="font-semibold text-sm">Monthly audience</div>
                <div className="text-2xl font-bold tabular-nums mt-1">{fmtCompact(ov.monthlyAudienceTotal)}</div>
              </div>
              <ProcessingClockHint days={2} />
            </div>
            <div onClick={(e) => e.stopPropagation()}>
              <TimeSeriesChart data={ov.monthlyAudienceSeries} height={120} ariaLabel="Monthly audience trend" />
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab("hub_audience")}
            className="studio-card-interactive p-5 text-left space-y-4"
          >
            <div>
              <div className="font-semibold text-sm">Watch behavior</div>
              <div className="text-xs text-neutral-400">Monthly audience</div>
            </div>
            <ProportionBar items={ov.watchBehavior} />
          </button>

          <button
            type="button"
            onClick={() => onOpenAdvanced("audience_age_gender")}
            className="studio-card-interactive p-5 text-left flex flex-col justify-between"
          >
            <div>
              <div className="font-semibold text-sm">Top demographics</div>
              <div className="text-xs text-neutral-400">Views • Last 28 days</div>
            </div>
            <div className="py-4 space-y-2">
              <div className="text-xl font-bold leading-snug">{ov.topDemographicsHeadline}</div>
              <div className="text-xs text-neutral-400">{ov.topDemographicsSub}</div>
            </div>
          </button>
        </div>
      </section>
    </div>
  );
}
