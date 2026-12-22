import type {
  AdvancedReportId,
  AdvancedRow,
  DateRangePreset,
  HeatmapCell,
  HourlyBar,
  InsightsDataBundle,
  KpiMetric,
  TimeSeriesPoint,
  VideoSummaryItem,
} from "./types";

export interface InsightsAdapter {
  getInsights(range: DateRangePreset): InsightsDataBundle;
  exportCsv(filename: string, headers: string[], rows: (string | number)[][]): void;
}

export const DATE_RANGE_META: Record<DateRangePreset, { label: string; days: number; subtitle: string }> = {
  "7d": { label: "Last 7 days", days: 7, subtitle: "Last 7 days" },
  "28d": { label: "Last 28 days", days: 28, subtitle: "Last 28 days" },
  "90d": { label: "Last 90 days", days: 90, subtitle: "Last 90 days" },
  "365d": { label: "Last 365 days", days: 365, subtitle: "Last 365 days" },
  lifetime: { label: "Lifetime", days: 180, subtitle: "Since channel launch" },
  year_2026: { label: "2026", days: 90, subtitle: "Year 2026" },
  year_2025: { label: "2025", days: 90, subtitle: "Year 2025" },
  month_2026_11: { label: "November 2026", days: 30, subtitle: "Nov 1 – Nov 30, 2026" },
  month_2026_10: { label: "October 2026", days: 31, subtitle: "Oct 1 – Oct 31, 2026" },
  month_2026_09: { label: "September 2026", days: 30, subtitle: "Sep 1 – Sep 30, 2026" },
};

function zeroKpi(unit: KpiMetric["unit"] = "count"): KpiMetric {
  return { value: 0, delta: 0, usualMin: 0, usualMax: 0, unit };
}

function buildZeroSeries(days: number): TimeSeriesPoint[] {
  const out: TimeSeriesPoint[] = [];
  const today = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 86_400_000);
    const iso = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    out.push({
      date: iso,
      label,
      value: 0,
      shorts: 0,
      videos: 0,
      posts: 0,
    });
  }
  return out;
}

function buildZeroHourlyBars(count: number, unitLabel: string): HourlyBar[] {
  return Array.from({ length: count }, (_, index) => ({
    index,
    rangeLabel: `${count - index}${unitLabel} ago`,
    views: 0,
  }));
}

function buildZeroHeatmap(): HeatmapCell[] {
  const cells: HeatmapCell[] = [];
  for (let day = 0; day < 7; day++) {
    for (let hour = 0; hour < 24; hour++) {
      cells.push({ day, hour, level: 0 });
    }
  }
  return cells;
}

const EMPTY_VIDEO: VideoSummaryItem = {
  id: "none",
  title: "No videos published yet",
  format: "video",
  durationLabel: "0:00",
  publishedAt: "—",
  views: 0,
  engagedViews: 0,
  watchHours: 0,
  subscribersDelta: 0,
  avgViewPct: 0,
  likes: 0,
  thumbGradient: ["#1e293b", "#0f172a"],
  live48hBars: Array(16).fill(0),
  live60mBars: Array(12).fill(0),
  live48hViews: 0,
  live60mViews: 0,
};

function sanitizeCsvCell(val: string | number): string {
  const s = String(val ?? "");
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function createInsightsAdapter(): InsightsAdapter {
  return {
    getInsights(range: DateRangePreset): InsightsDataBundle {
      const meta = DATE_RANGE_META[range] || DATE_RANGE_META["28d"];
      const zeroSeries = buildZeroSeries(Math.min(meta.days, 90));
      const zeroSpark = buildZeroSeries(14);
      const byReport: Record<AdvancedReportId, AdvancedRow[]> = {
        top_content_28d: [],
        traffic_sources_28d: [],
        top_geographies_28d: [],
        audience_age_gender: [],
        audience_size_growth: [],
        audience_retention: [],
        first_24h_performance: [],
        realtime_performance: [],
        live_subscriber_count: [],
      };

      return {
        channel: {
          name: "Your Studio",
          handle: "Connect your channel",
          avatarInitials: "OS",
          totalSubscribers: 0,
          timezone: "Asia/Kolkata",
        },
        range,
        rangeLabel: meta.label,
        rangeDatesSubtitle: meta.subtitle,
        overview: {
          views: zeroKpi("count"),
          watchTimeHours: zeroKpi("hours"),
          subscribers: zeroKpi("signed"),
          viewsSeries: zeroSeries,
          realtime48hTotal: 0,
          realtime48hBars: buildZeroHourlyBars(48, "h"),
          realtime60mTotal: 0,
          realtime60mBars: buildZeroHourlyBars(60, "m"),
          watchedRightNow: [],
          recentVideo: { ...EMPTY_VIDEO, windowLabel: "No uploads yet" },
          topContent28d: [],
          howViewersFind: [],
          monthlyAudienceTotal: 0,
          monthlyAudienceSeries: zeroSeries,
          watchBehavior: [],
          topDemographicsHeadline: "No data yet",
          topDemographicsSub: "Connect your YouTube channel with views to populate demographics.",
        },
        content: {
          allViewsSeries: zeroSeries,
          newViewersByFormat: [],
          regularViewersByFormat: [],
          subscribersByFormat: [],
          typicalViewsByFormat: [],
          viewersAcrossFormatsEnoughData: false,
          trafficSources: [],
          shorts: {
            views: zeroKpi("count"),
            viewsSeries: zeroSeries,
            engagedViews: { ...zeroKpi("count"), spark: zeroSpark },
            likes: { ...zeroKpi("count"), spark: zeroSpark },
            subscribers: { ...zeroKpi("signed"), spark: zeroSpark },
            stayedVsSwiped: [],
            discoveryByFilter: {
              overall: [],
              external: [],
              youtube_search: [],
              suggested: [],
            },
            topShorts: [],
          },
          posts: {
            impressions: zeroKpi("count"),
            impressionsSeries: zeroSeries,
            likes: { ...zeroKpi("count"), spark: zeroSpark },
            subscribers: { ...zeroKpi("signed"), spark: zeroSpark },
            topPosts: [],
          },
        },
        audience: {
          monthlyAudienceTotal: 0,
          monthlyAudienceSeries: zeroSeries,
          subscribersDelta: zeroKpi("signed"),
          subscribersSeries: zeroSeries,
          watchBehavior: [],
          popularByBehavior: { new: [], casual: [], regular: [] },
          growingAudienceEnoughData: false,
          subtitleLanguages: [],
          activeHoursHeatmap: buildZeroHeatmap(),
          notificationsEnoughData: false,
          deviceTypes: [],
          watchTimeFromSubscribers: [],
          geographies: [],
          ageBrackets: { all: [], shorts: [] },
          genderSplit: { all: [], shorts: [] },
          channelsAudienceWatchesEnoughData: false,
          whatAudienceWatchesEnoughData: false,
        },
        advanced: {
          byReport,
          subscriberGrowth28d: buildZeroSeries(28),
        },
      };
    },

    exportCsv(filename: string, headers: string[], rows: (string | number)[][]) {
      const csv = [
        headers.map(sanitizeCsvCell).join(","),
        ...rows.map((r) => r.map(sanitizeCsvCell).join(",")),
      ].join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    },
  };
}

export const defaultInsightsAdapter = createInsightsAdapter();
