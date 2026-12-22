"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AlertCircle, RefreshCw, SlidersHorizontal } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { defaultInsightsAdapter } from "@/lib/insights/adapter";
import type {
  AdvancedReportId,
  DateRangePreset,
  HourlyBar,
  InsightsDataBundle,
  InsightsTabKey,
  SegmentItem,
  VideoSummaryItem,
} from "@/lib/insights/types";
import { AdvancedModeOverlay } from "./AdvancedModeOverlay";
import { AudienceTab } from "./AudienceTab";
import { ContentTab } from "./ContentTab";
import { OverviewTab } from "./OverviewTab";

const TABS: { key: InsightsTabKey; label: string }[] = [
  { key: "hub_overview", label: "Overview" },
  { key: "hub_content", label: "Content" },
  { key: "hub_audience", label: "Audience" },
];

interface LiveYouTubeInsightsResponse {
  connected: boolean;
  notice?: string;
  channel?: {
    name: string;
    handle: string;
    avatarUrl?: string;
    totalSubscribers: number;
    totalViews: number;
    videoCount: number;
  };
  totals?: {
    views: number;
    watchTimeHours: number;
    subscribersDelta: number;
    realtime48hTotal: number;
  };
  dailySeries?: Array<{
    date: string;
    label: string;
    value: number;
    watchHours: number;
    subsNet: number;
    likes: number;
  }>;
  realtime48hBars?: HourlyBar[];
  videos?: VideoSummaryItem[];
  trafficSources?: SegmentItem[];
  geographies?: SegmentItem[];
  deviceTypes?: SegmentItem[];
}

export function InsightsHub({ activeTab }: { activeTab: InsightsTabKey }) {
  const router = useRouter();

  const [range, setRange] = useState<DateRangePreset>("28d");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [advancedReport, setAdvancedReport] = useState<AdvancedReportId>("top_content_28d");
  const [liveRes, setLiveRes] = useState<LiveYouTubeInsightsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadLiveInsights = async (targetRange: DateRangePreset) => {
    setLoading(true);
    try {
      const res = await apiFetch<LiveYouTubeInsightsResponse>(
        `/api/youtube/insights?range=${encodeURIComponent(targetRange)}`
      );
      setLiveRes(res);
    } catch {
      setLiveRes({ connected: false, notice: "Unable to fetch live YouTube insights." });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadLiveInsights(range);
  }, [range]);

  const data: InsightsDataBundle = useMemo(() => {
    const base = defaultInsightsAdapter.getInsights(range);
    if (!liveRes?.connected || !liveRes.channel) return base;

    const videos = liveRes.videos || [];
    const sortedVideos = [...videos].sort((a, b) => b.views - a.views);
    const shorts = sortedVideos.filter((v) => v.format === "short");
    const longVideos = sortedVideos.filter((v) => v.format === "video");
    const daily = liveRes.dailySeries || [];
    const viewsSeries =
      daily.length > 0
        ? daily.map((d) => ({
            date: d.date,
            label: d.label,
            value: d.value,
            shorts: shorts.length > 0 && longVideos.length === 0 ? d.value : 0,
            videos: longVideos.length > 0 || shorts.length === 0 ? d.value : 0,
            posts: 0,
          }))
        : base.overview.viewsSeries;

    const subsSeries =
      daily.length > 0
        ? daily.map((d) => ({ date: d.date, label: d.label, value: d.subsNet }))
        : base.audience.subscribersSeries;

    const totalSubsCurrent = liveRes.channel.totalSubscribers;
    let runningSubDelta = daily.reduce((s, d) => s + d.subsNet, 0);
    const subscriberGrowthSeries =
      daily.length > 0
        ? daily.map((d) => {
            const val = Math.max(0, totalSubsCurrent - runningSubDelta);
            runningSubDelta -= d.subsNet;
            return { date: d.date, label: d.label, value: val };
          })
        : base.advanced.subscriberGrowth28d;

    const totalViewsRange = liveRes.totals?.views ?? 0;
    const totalWatchHours = liveRes.totals?.watchTimeHours ?? 0;
    const totalSubsDelta = liveRes.totals?.subscribersDelta ?? 0;
    const realtime48h = liveRes.totals?.realtime48hTotal ?? 0;
    const realtime48hBars =
      liveRes.realtime48hBars && liveRes.realtime48hBars.length > 0
        ? liveRes.realtime48hBars
        : base.overview.realtime48hBars;

    const initials = liveRes.channel.name
      .split(" ")
      .map((w) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();

    const topGeo = liveRes.geographies?.[0];

    const videoRows = sortedVideos.map((v) => ({
      id: v.id,
      label: v.title,
      durationLabel: v.durationLabel,
      publishDate: v.publishedAt,
      thumbnailUrl: v.thumbnailUrl,
      thumbGradient: v.thumbGradient,
      views: v.views,
      watchHours: v.watchHours,
      subscribers: v.subscribersDelta,
      impressions: 0,
      ctrPct: 0,
      live48hViews: v.live48hViews || v.views,
      live60mViews: v.live60mViews || 0,
    }));

    return {
      ...base,
      channel: {
        ...base.channel,
        name: liveRes.channel.name,
        handle: liveRes.channel.handle,
        avatarInitials: initials || "YT",
        avatarUrl: liveRes.channel.avatarUrl,
        totalSubscribers: liveRes.channel.totalSubscribers,
      },
      overview: {
        ...base.overview,
        views: { value: totalViewsRange, delta: 0, usualMin: 0, usualMax: 0, unit: "count" },
        watchTimeHours: {
          value: totalWatchHours,
          delta: 0,
          usualMin: 0,
          usualMax: 0,
          unit: "hours",
        },
        subscribers: {
          value: totalSubsDelta,
          delta: 0,
          usualMin: 0,
          usualMax: 0,
          unit: "signed",
        },
        viewsSeries,
        realtime48hTotal: realtime48h,
        realtime48hBars,
        monthlyAudienceTotal: totalViewsRange,
        monthlyAudienceSeries: viewsSeries,
        watchedRightNow: sortedVideos.slice(0, 3),
        recentVideo: videos[0]
          ? { ...videos[0], windowLabel: `Published ${videos[0].publishedAt}` }
          : base.overview.recentVideo,
        topContent28d: sortedVideos.slice(0, 5),
        howViewersFind: liveRes.trafficSources || [],
        topDemographicsHeadline: topGeo ? `${topGeo.label} (${topGeo.pct}%)` : "No geography data yet",
        topDemographicsSub: topGeo
          ? "Top viewing region from YouTube Analytics"
          : "Need more views in this range to break down regions.",
      },
      content: {
        ...base.content,
        allViewsSeries: viewsSeries,
        trafficSources: liveRes.trafficSources || [],
        typicalViewsByFormat: [
          ...(shorts.length > 0
            ? [
                {
                  label: "Shorts",
                  views: Math.round(shorts.reduce((s, v) => s + v.views, 0) / shorts.length),
                  color: "#7e7bf6",
                },
              ]
            : []),
          ...(longVideos.length > 0
            ? [
                {
                  label: "Videos",
                  views: Math.round(longVideos.reduce((s, v) => s + v.views, 0) / longVideos.length),
                  color: "#38bdf8",
                },
              ]
            : []),
        ],
        shorts: {
          ...base.content.shorts,
          views: {
            value: shorts.reduce((s, v) => s + v.views, 0),
            delta: 0,
            usualMin: 0,
            usualMax: 0,
            unit: "count",
          },
          viewsSeries: shorts.length > 0 ? viewsSeries : base.content.shorts.viewsSeries,
          engagedViews: {
            value: shorts.reduce((s, v) => s + v.engagedViews, 0),
            delta: 0,
            usualMin: 0,
            usualMax: 0,
            unit: "count",
            spark: viewsSeries.slice(-14),
          },
          likes: {
            value: shorts.reduce((s, v) => s + v.likes, 0),
            delta: 0,
            usualMin: 0,
            usualMax: 0,
            unit: "count",
            spark: daily.slice(-14).map((d) => ({ date: d.date, label: d.label, value: d.likes })),
          },
          topShorts: shorts.slice(0, 5),
        },
      },
      audience: {
        ...base.audience,
        monthlyAudienceTotal: totalViewsRange,
        monthlyAudienceSeries: viewsSeries,
        subscribersDelta: {
          value: totalSubsDelta,
          delta: 0,
          usualMin: 0,
          usualMax: 0,
          unit: "signed",
        },
        subscribersSeries: subsSeries,
        popularByBehavior: {
          new: sortedVideos.slice(0, 3),
          casual: sortedVideos.slice(0, 3),
          regular: sortedVideos.slice(0, 3),
        },
        geographies: liveRes.geographies || [],
        deviceTypes: liveRes.deviceTypes || [],
      },
      advanced: {
        ...base.advanced,
        subscriberGrowth28d: subscriberGrowthSeries,
        byReport: {
          ...base.advanced.byReport,
          top_content_28d: videoRows,
          realtime_performance: videoRows,
          first_24h_performance: videoRows,
          audience_size_growth: videoRows,
          audience_retention: videoRows,
          traffic_sources_28d: (liveRes.trafficSources || []).map((t) => ({
            id: t.key,
            label: t.label,
            views: t.value || 0,
            watchHours: 0,
            subscribers: 0,
            impressions: 0,
            ctrPct: 0,
          })),
          top_geographies_28d: (liveRes.geographies || []).map((g) => ({
            id: g.key,
            label: g.label,
            views: g.value || 0,
            watchHours: 0,
            subscribers: 0,
            impressions: 0,
            ctrPct: 0,
          })),
        },
      },
    };
  }, [range, liveRes]);

  const handleOpenAdvanced = (report: AdvancedReportId = "top_content_28d") => {
    setAdvancedReport(report);
    setAdvancedOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-white/10 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {data.channel.avatarUrl ? (
              <img
                src={data.channel.avatarUrl}
                alt={data.channel.name}
                referrerPolicy="no-referrer"
                className="h-10 w-10 rounded-full object-cover ring-2 ring-[#7c6df6]/40 shrink-0"
              />
            ) : (
              <div className="h-10 w-10 rounded-full bg-gradient-to-br from-[#7c6df6] via-[#38bdf8] to-[#fb7185] flex items-center justify-center text-xs font-bold text-white shrink-0">
                {data.channel.avatarInitials}
              </div>
            )}
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight">Channel insights</h1>
              <p className="text-xs text-slate-400 mt-0.5">
                {data.channel.name} · {data.channel.handle}
                {loading ? " · Syncing live YouTube data..." : ""}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadLiveInsights(range)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium bg-white/[0.05] border border-white/15 text-white hover:bg-white/[0.1] transition disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Sync
            </button>
            <button
              type="button"
              onClick={() => handleOpenAdvanced("top_content_28d")}
              className="btn-aurora inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold transition"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Advanced mode
            </button>
          </div>
        </div>

        {liveRes?.notice && (
          <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 text-xs text-amber-200 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>{liveRes.notice}</span>
          </div>
        )}

        <nav aria-label="Channel insights sections" className="flex items-center gap-6 overflow-x-auto">
          {TABS.map((t) => {
            const active = t.key === activeTab;
            return (
              <Link
                key={t.key}
                href={`/analytics/${t.key}`}
                className={`pb-3 text-sm font-medium whitespace-nowrap border-b-2 transition ${
                  active
                    ? "border-[#7c6df6] text-white"
                    : "border-transparent text-slate-400 hover:text-white"
                }`}
              >
                {t.label}
              </Link>
            );
          })}
        </nav>
      </div>

      {activeTab === "hub_overview" && (
        <OverviewTab
          data={data}
          live48hOffset={0}
          liveSubOffset={0}
          range={range}
          onRangeChange={setRange}
          onOpenAdvanced={handleOpenAdvanced}
          onNavigateTab={(tab) => router.push(`/analytics/${tab}`)}
        />
      )}

      {activeTab === "hub_content" && (
        <ContentTab
          data={data}
          range={range}
          onRangeChange={setRange}
          onOpenAdvanced={handleOpenAdvanced}
        />
      )}

      {activeTab === "hub_audience" && (
        <AudienceTab
          data={data}
          range={range}
          onRangeChange={setRange}
          onOpenAdvanced={handleOpenAdvanced}
        />
      )}

      <AdvancedModeOverlay
        open={advancedOpen}
        reportId={advancedReport}
        onReportChange={setAdvancedReport}
        range={range}
        onRangeChange={setRange}
        data={data}
        live48hOffset={0}
        liveSubOffset={0}
        onClose={() => setAdvancedOpen(false)}
      />
    </div>
  );
}
