"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AlertCircle, ExternalLink, RefreshCw, SlidersHorizontal, X } from "lucide-react";
import { apiFetch, fmtCompact } from "@/lib/api";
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
import { ProportionBar } from "./ProportionBar";
import { TimeSeriesChart } from "./TimeSeriesChart";

const TABS: { key: InsightsTabKey; label: string }[] = [
  { key: "hub_overview", label: "Overview" },
  { key: "hub_content", label: "Content" },
  { key: "hub_audience", label: "Audience" },
];

interface ConnectedAccountSummary {
  id: string;
  platform: "youtube" | "instagram" | "facebook";
  handle: string;
  displayName: string;
  externalId: string;
  avatarUrl?: string;
}

interface SingleVideoInsightsResponse {
  ok: boolean;
  videoId?: string;
  dailySeries?: Array<{ date: string; label: string; value: number; watchHours: number; subsNet: number; likes: number }>;
  trafficSources?: SegmentItem[];
  error?: string;
}

interface LiveYouTubeInsightsResponse {
  connected: boolean;
  platform?: "youtube" | "instagram" | "facebook";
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
  const [accountsList, setAccountsList] = useState<ConnectedAccountSummary[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<string>("");
  const [liveRes, setLiveRes] = useState<LiveYouTubeInsightsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedVideo, setSelectedVideo] = useState<VideoSummaryItem | null>(null);
  const [videoDetail, setVideoDetail] = useState<SingleVideoInsightsResponse | null>(null);
  const [videoDetailLoading, setVideoDetailLoading] = useState(false);

  const selectedAccount = useMemo(
    () => accountsList.find((a) => a.id === selectedAccountId) || accountsList[0] || null,
    [accountsList, selectedAccountId]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await apiFetch<{ accounts?: ConnectedAccountSummary[] }>("/api/accounts");
        if (!cancelled && Array.isArray(res.accounts) && res.accounts.length > 0) {
          setAccountsList(res.accounts);
          setSelectedAccountId((prev) => prev || res.accounts![0].id);
        }
      } catch {
        // fallback to default YouTube insights
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const loadLiveInsights = async (targetRange: DateRangePreset, targetAcc?: ConnectedAccountSummary | null) => {
    setLoading(true);
    const acc = targetAcc !== undefined ? targetAcc : selectedAccount;
    const isMeta = acc && (acc.platform === "instagram" || acc.platform === "facebook");
    const url = isMeta
      ? `/api/meta/insights?accountId=${encodeURIComponent(acc.id)}&range=${encodeURIComponent(targetRange)}`
      : `/api/youtube/insights?range=${encodeURIComponent(targetRange)}`;
    try {
      const res = await apiFetch<LiveYouTubeInsightsResponse>(url);
      setLiveRes(res);
    } catch {
      setLiveRes({
        connected: false,
        notice: `Unable to fetch live ${isMeta ? acc.platform : "YouTube"} insights.`,
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadLiveInsights(range, selectedAccount);
  }, [range, selectedAccount?.id]);

  useEffect(() => {
    if (!selectedVideo) {
      setVideoDetail(null);
      return;
    }
    const platform = selectedVideo.platform || selectedAccount?.platform || "youtube";
    if (platform !== "youtube") {
      setVideoDetail(null);
      return;
    }
    let cancelled = false;
    setVideoDetailLoading(true);
    apiFetch<SingleVideoInsightsResponse>(
      `/api/youtube/video-insights?videoId=${encodeURIComponent(selectedVideo.id)}&range=${encodeURIComponent(range)}`
    )
      .then((res) => {
        if (!cancelled) setVideoDetail(res);
      })
      .catch(() => {
        if (!cancelled) setVideoDetail(null);
      })
      .finally(() => {
        if (!cancelled) setVideoDetailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedVideo?.id, range, selectedAccount?.platform]);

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
        allVideos: sortedVideos,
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
          topShorts: shorts,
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
                {loading ? ` · Syncing live ${selectedAccount?.platform || "YouTube"} data...` : ""}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadLiveInsights(range, selectedAccount)}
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

        {accountsList.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {accountsList.map((acc) => {
              const active = (selectedAccount?.id || "") === acc.id;
              const badgeColor =
                acc.platform === "youtube"
                  ? "bg-red-500/20 text-red-300"
                  : acc.platform === "instagram"
                    ? "bg-pink-500/20 text-pink-300"
                    : "bg-blue-500/20 text-blue-300";
              return (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => {
                    setSelectedVideo(null);
                    setSelectedAccountId(acc.id);
                  }}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                    active
                      ? "bg-white text-[#06070a] border-white"
                      : "bg-white/[0.04] text-slate-300 border-white/10 hover:bg-white/[0.09]"
                  }`}
                >
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] uppercase font-semibold ${
                      active ? "bg-black/10 text-[#06070a]" : badgeColor
                    }`}
                  >
                    {acc.platform === "youtube" ? "YT" : acc.platform === "instagram" ? "IG" : "FB"}
                  </span>
                  <span className="truncate max-w-[160px]">{acc.displayName || acc.handle}</span>
                </button>
              );
            })}
          </div>
        )}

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
          onSelectVideo={setSelectedVideo}
        />
      )}

      {activeTab === "hub_content" && (
        <ContentTab
          data={data}
          range={range}
          onRangeChange={setRange}
          onOpenAdvanced={handleOpenAdvanced}
          onSelectVideo={setSelectedVideo}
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

      {selectedVideo && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedVideo(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl bg-[#0d1017] border border-white/15 p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="w-24 h-14 rounded-lg overflow-hidden bg-[#151a28] ring-1 ring-white/10 shrink-0">
                  {selectedVideo.thumbnailUrl && (
                    <img
                      src={selectedVideo.thumbnailUrl}
                      alt={selectedVideo.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] uppercase tracking-wider text-[#c4b5fd] font-semibold">
                    Video Insights · {selectedVideo.durationLabel || selectedVideo.format}
                  </div>
                  <h3 className="text-base font-bold text-white leading-snug mt-0.5 break-words">
                    {selectedVideo.title}
                  </h3>
                  <div className="text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-2">
                    <span>Published {selectedVideo.publishedAt}</span>
                    {selectedVideo.permalink && (
                      <a
                        href={selectedVideo.permalink}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[#c4b5fd] hover:underline"
                      >
                        Open original <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedVideo(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
                aria-label="Close video insights"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3.5">
                <div className="text-[11px] text-slate-400">Views</div>
                <div className="text-xl font-bold font-mono-num mt-1">{fmtCompact(selectedVideo.views)}</div>
              </div>
              <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3.5">
                <div className="text-[11px] text-slate-400">Likes</div>
                <div className="text-xl font-bold font-mono-num mt-1">{fmtCompact(selectedVideo.likes)}</div>
              </div>
              <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3.5">
                <div className="text-[11px] text-slate-400">Comments</div>
                <div className="text-xl font-bold font-mono-num mt-1">
                  {fmtCompact(selectedVideo.comments ?? 0)}
                </div>
              </div>
              {(selectedVideo.platform || selectedAccount?.platform) === "instagram" ? (
                <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3.5">
                  <div className="text-[11px] text-slate-400">Reach</div>
                  <div className="text-xl font-bold font-mono-num mt-1">
                    {fmtCompact(selectedVideo.reach ?? selectedVideo.engagedViews)}
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3.5">
                  <div className="text-[11px] text-slate-400">Watch time</div>
                  <div className="text-xl font-bold font-mono-num mt-1">{selectedVideo.watchHours}h</div>
                </div>
              )}
            </div>

            {(selectedVideo.platform || selectedAccount?.platform) === "instagram" ? (
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3">
                  <div className="text-[11px] text-slate-400">Shares</div>
                  <div className="text-lg font-semibold font-mono-num mt-0.5">
                    {fmtCompact(selectedVideo.shares ?? 0)}
                  </div>
                </div>
                <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3">
                  <div className="text-[11px] text-slate-400">Saved</div>
                  <div className="text-lg font-semibold font-mono-num mt-0.5">
                    {fmtCompact(selectedVideo.saved ?? 0)}
                  </div>
                </div>
                <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3">
                  <div className="text-[11px] text-slate-400">Engagement rate</div>
                  <div className="text-lg font-semibold font-mono-num mt-0.5">{selectedVideo.avgViewPct}%</div>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3">
                    <div className="text-[11px] text-slate-400">Average % viewed</div>
                    <div className="text-lg font-semibold font-mono-num mt-0.5">{selectedVideo.avgViewPct}%</div>
                  </div>
                  <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3">
                    <div className="text-[11px] text-slate-400">Subscribers gained</div>
                    <div className="text-lg font-semibold font-mono-num mt-0.5">
                      +{fmtCompact(selectedVideo.subscribersDelta)}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl bg-white/[0.03] border border-white/10 p-4 space-y-3">
                  <div className="text-xs font-semibold text-slate-200">
                    Daily views ({data.rangeLabel})
                  </div>
                  {videoDetailLoading ? (
                    <div className="text-xs text-slate-400 py-6 text-center">Loading video analytics...</div>
                  ) : videoDetail?.dailySeries && videoDetail.dailySeries.length > 0 ? (
                    <TimeSeriesChart
                      data={videoDetail.dailySeries}
                      height={160}
                      ariaLabel="Single video daily views"
                    />
                  ) : (
                    <div className="text-xs text-slate-400 py-4">No daily view breakdown available for this range.</div>
                  )}
                </div>

                {videoDetail?.trafficSources && videoDetail.trafficSources.length > 0 && (
                  <div className="rounded-xl bg-white/[0.03] border border-white/10 p-4 space-y-3">
                    <div className="text-xs font-semibold text-slate-200">How viewers found this video</div>
                    <ProportionBar items={videoDetail.trafficSources} />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
