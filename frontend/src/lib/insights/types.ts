export type InsightsTabKey = "hub_overview" | "hub_content" | "hub_audience";

export type DateRangePreset =
  | "7d"
  | "28d"
  | "90d"
  | "365d"
  | "lifetime"
  | "year_2026"
  | "year_2025"
  | "month_2026_11"
  | "month_2026_10"
  | "month_2026_09";

export type ContentSubTab = "all" | "shorts" | "posts";
export type ShortsDiscoveryFilter = "overall" | "external" | "youtube_search" | "suggested";
export type AudienceBehaviorFilter = "new" | "casual" | "regular";

export type AdvancedReportId =
  | "top_content_28d"
  | "traffic_sources_28d"
  | "top_geographies_28d"
  | "audience_age_gender"
  | "audience_size_growth"
  | "audience_retention"
  | "first_24h_performance"
  | "realtime_performance"
  | "live_subscriber_count";

export interface KpiMetric {
  value: number;
  delta: number;
  usualMin: number;
  usualMax: number;
  unit?: "count" | "hours" | "signed";
}

export interface TimeSeriesPoint {
  date: string;
  label: string;
  value: number;
  publishedCount?: number;
  publishedTitles?: string[];
  isProcessing?: boolean;
  shorts?: number;
  videos?: number;
  posts?: number;
}

export interface HourlyBar {
  index: number;
  rangeLabel: string;
  views: number;
}

export interface VideoSummaryItem {
  id: string;
  title: string;
  format: "short" | "video" | "post";
  durationLabel: string;
  publishedAt: string;
  views: number;
  engagedViews: number;
  watchHours: number;
  subscribersDelta: number;
  avgViewPct: number;
  likes: number;
  comments?: number;
  shares?: number;
  saved?: number;
  reach?: number;
  permalink?: string;
  platform?: "youtube" | "instagram" | "facebook";
  thumbnailUrl?: string;
  thumbGradient: [string, string];
  live48hBars: number[];
  live60mBars: number[];
  live48hViews: number;
  live60mViews: number;
}

export interface SegmentItem {
  key: string;
  label: string;
  pct: number;
  value?: number;
  color: string;
  note?: string;
}

export interface HeatmapCell {
  day: number;
  hour: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface AdvancedRow {
  id: string;
  label: string;
  sublabel?: string;
  durationLabel?: string;
  publishDate?: string;
  thumbnailUrl?: string;
  thumbGradient?: [string, string];
  views: number;
  watchHours: number;
  subscribers: number;
  impressions: number;
  ctrPct: number;
  live48hViews?: number;
  live60mViews?: number;
  live48hBars?: number[];
  live60mBars?: number[];
}

export interface InsightsDataBundle {
  channel: {
    name: string;
    handle: string;
    avatarInitials: string;
    avatarUrl?: string;
    totalSubscribers: number;
    timezone: string;
  };
  range: DateRangePreset;
  rangeLabel: string;
  rangeDatesSubtitle: string;
  overview: {
    views: KpiMetric;
    watchTimeHours: KpiMetric;
    subscribers: KpiMetric;
    viewsSeries: TimeSeriesPoint[];
    realtime48hTotal: number;
    realtime48hBars: HourlyBar[];
    realtime60mTotal: number;
    realtime60mBars: HourlyBar[];
    watchedRightNow: VideoSummaryItem[];
    recentVideo: VideoSummaryItem & { windowLabel: string };
    topContent28d: VideoSummaryItem[];
    howViewersFind: SegmentItem[];
    monthlyAudienceTotal: number;
    monthlyAudienceSeries: TimeSeriesPoint[];
    watchBehavior: SegmentItem[];
    topDemographicsHeadline: string;
    topDemographicsSub: string;
  };
  content: {
    allVideos?: VideoSummaryItem[];
    allViewsSeries: TimeSeriesPoint[];
    newViewersByFormat: SegmentItem[];
    regularViewersByFormat: SegmentItem[];
    subscribersByFormat: SegmentItem[];
    typicalViewsByFormat: { label: string; views: number; color: string }[];
    viewersAcrossFormatsEnoughData: boolean;
    trafficSources: SegmentItem[];
    shorts: {
      views: KpiMetric;
      viewsSeries: TimeSeriesPoint[];
      engagedViews: KpiMetric & { spark: TimeSeriesPoint[] };
      likes: KpiMetric & { spark: TimeSeriesPoint[] };
      subscribers: KpiMetric & { spark: TimeSeriesPoint[] };
      stayedVsSwiped: SegmentItem[];
      discoveryByFilter: Record<ShortsDiscoveryFilter, SegmentItem[]>;
      topShorts: VideoSummaryItem[];
    };
    posts: {
      impressions: KpiMetric;
      impressionsSeries: TimeSeriesPoint[];
      likes: KpiMetric & { spark: TimeSeriesPoint[] };
      subscribers: KpiMetric & { spark: TimeSeriesPoint[] };
      topPosts: VideoSummaryItem[];
    };
  };
  audience: {
    monthlyAudienceTotal: number;
    monthlyAudienceSeries: TimeSeriesPoint[];
    subscribersDelta: KpiMetric;
    subscribersSeries: TimeSeriesPoint[];
    watchBehavior: SegmentItem[];
    popularByBehavior: Record<AudienceBehaviorFilter, VideoSummaryItem[]>;
    growingAudienceEnoughData: boolean;
    subtitleLanguages: SegmentItem[];
    activeHoursHeatmap: HeatmapCell[];
    notificationsEnoughData: boolean;
    deviceTypes: SegmentItem[];
    watchTimeFromSubscribers: SegmentItem[];
    geographies: SegmentItem[];
    ageBrackets: Record<"all" | "shorts", SegmentItem[]>;
    genderSplit: Record<"all" | "shorts", SegmentItem[]>;
    channelsAudienceWatchesEnoughData: boolean;
    whatAudienceWatchesEnoughData: boolean;
  };
  advanced: {
    byReport: Record<AdvancedReportId, AdvancedRow[]>;
    subscriberGrowth28d: TimeSeriesPoint[];
  };
}
