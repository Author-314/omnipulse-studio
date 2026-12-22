export type Platform = "youtube" | "instagram" | "facebook";
export type PlatformFilter = "all" | Platform;
export type ContentFormat = "short" | "video" | "post";
export type DateRangeKey = "7d" | "28d" | "90d" | "365d";
export type PublishStatus = "draft" | "scheduled" | "published" | "failed";

export interface SocialAccount {
  id: string;
  platform: Platform;
  handle: string;
  displayName: string;
  externalId: string;
  avatarColor: string;
  status: "live" | "demo" | "paused";
  followers: number;
  followersDelta28d: number;
  totalViews: number;
  viewsLast48h: number;
  liveViewsPerMin: number;
  watchHours28d: number;
  avgViewDurationSec: number;
  engagementRatePct: number;
  mediaCount: number;
  lastSyncedAt: string;
  createdAt: string;
}

export interface TrafficSourceMetric {
  key: string;
  label: string;
  platform: Platform;
  accountId: string;
  views: number;
  liveDelta: number;
  sharePct: number;
  avgDurationSec: number;
  color: string;
}

export interface LivePulseBucket {
  timestamp: string;
  label: string;
  total: number;
  youtube: number;
  instagram: number;
  facebook: number;
}

export interface LivePulseSnapshot {
  syncedAt: string;
  nextSyncAt: string;
  intervalSec: number;
  totalLiveViews48h: number;
  deltaSinceLastSync: number;
  byPlatform: Record<Platform, { views48h: number; delta: number; accounts: number }>;
  buckets60m: LivePulseBucket[];
  liveSources: TrafficSourceMetric[];
  activeAccounts: Pick<
    SocialAccount,
    "id" | "platform" | "handle" | "displayName" | "status" | "followers" | "viewsLast48h" | "liveViewsPerMin" | "lastSyncedAt"
  >[];
}

export interface ScheduledItem {
  id: string;
  title: string;
  caption: string;
  hashtags: string;
  format: ContentFormat;
  accountIds: string[];
  platforms: Platform[];
  mediaUrl: string;
  thumbnailUrl?: string;
  scheduledAt: string;
  timezone: string;
  status: PublishStatus;
  publishedAt?: string;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ContentPerformanceItem {
  id: string;
  accountId: string;
  accountHandle: string;
  platform: Platform;
  format: ContentFormat;
  title: string;
  publishedAt: string;
  durationSec: number;
  views: number;
  engagedViews: number;
  stayedToWatchPct: number;
  avgViewDurationSec: number;
  watchHours: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  topSource: string;
}

export interface DailyAnalyticsPoint {
  date: string;
  label: string;
  youtube: number;
  instagram: number;
  facebook: number;
  total: number;
  watchHours: number;
  engagement: number;
}

export interface AnalyticsDeskResponse {
  range: DateRangeKey;
  platform: PlatformFilter;
  accountId: string;
  format: "all" | ContentFormat;
  generatedAt: string;
  kpis: {
    totalViews: number;
    viewsDeltaPct: number;
    engagedViews: number;
    watchHours: number;
    followersTotal: number;
    followersNet: number;
    avgStayPct: number;
    avgDurationSec: number;
    engagementRatePct: number;
  };
  platformBreakdown: Record<
    Platform,
    {
      views: number;
      sharePct: number;
      watchHours: number;
      followers: number;
      engagementRatePct: number;
      avgStayPct: number;
      accounts: number;
    }
  >;
  timeline: DailyAnalyticsPoint[];
  trafficSources: TrafficSourceMetric[];
  retentionCurve: { label: string; pct: number; benchmark: number }[];
  topContent: ContentPerformanceItem[];
  accounts: SocialAccount[];
}

export interface StudioDatabase {
  accounts: SocialAccount[];
  schedules: ScheduledItem[];
  content: ContentPerformanceItem[];
  liveHistory: LivePulseBucket[];
  lastDelta: number;
  lastSyncedAt: string;
}
