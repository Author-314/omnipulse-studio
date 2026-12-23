// Shared server-side domain types and constants for OmniPulse API routes.

export type Platform = "youtube" | "instagram" | "facebook";
export type ContentFormat = "short" | "video" | "post";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  picture?: string;
  provider: "google" | "meta";
  scopes?: string[];
  exp: number;
}

export interface OAuthTokens {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
  scope: string;
}

export interface ConnectedAccount {
  id: string;
  platform: Platform;
  handle: string;
  displayName: string;
  externalId: string;
  avatarUrl?: string;
  status: "live" | "paused";
  followers: number;
  totalViews: number;
  videoCount?: number;
  viewsLast48h: number;
  liveViewsPerMin: number;
  engagementRatePct: number;
  permissions?: string[];
  lastSyncedAt: string;
}

export interface ScheduledPost {
  id: string;
  title: string;
  caption: string;
  hashtags: string;
  format: ContentFormat;
  mediaUrl: string;
  accountIds: string[];
  platforms: Platform[];
  scheduledAt: string;
  timezone: string;
  status: "draft" | "scheduled" | "published" | "failed";
  publishedAt?: string;
  createdAt: string;
}

export interface MetaTokenPayload {
  accessToken: string;
  expiresAt?: number;
  scope?: string;
}

export interface IgMediaParsed {
  id: string;
  title: string;
  format: "short" | "video" | "post";
  durationLabel: string;
  publishedAt: string;
  timestampMs: number;
  views: number;
  engagedViews: number;
  watchHours: number;
  subscribersDelta: number;
  avgViewPct: number;
  likes: number;
  comments: number;
  shares: number;
  saved: number;
  reach: number;
  permalink?: string;
  platform: "instagram";
  thumbnailUrl?: string;
  thumbGradient: [string, string];
  live48hBars: number[];
  live60mBars: number[];
  live48hViews: number;
  live60mViews: number;
}

export interface LiveTrackingStats {
  enabled: boolean;
  snapshotCount: number;
  trackingSince: string | null;
  lastSnapshotAt?: string | null;
  viewsLast60m: number;
  viewsLast48hSnapshot: number;
  viewsPerMin: number;
  viewsPerSec: number;
  buckets60m: Array<{ label: string; youtube: number; instagram: number; facebook: number; total: number }>;
  perChannel?: Record<string, { views48h: number; viewsPerMin: number }>;
}

export const TRAFFIC_LABELS: Record<string, string> = {
  SHORTS: "Shorts feed",
  SHORTS_CONTENT_LINKS: "Shorts related link",
  YT_SEARCH: "YouTube search",
  SUBSCRIBER: "Browse features",
  RELATED_VIDEO: "Suggested videos",
  EXT_URL: "External",
  YT_CHANNEL: "Channel pages",
  YT_OTHER_PAGE: "Other YouTube features",
  NO_LINK_OTHER: "Direct or unknown",
  PLAYLIST: "Playlists",
  NOTIFICATION: "Notifications",
  END_SCREEN: "End screens",
  ANNOTATION: "Cards & annotations",
  ADVERTISING: "YouTube advertising",
};

export const PALETTE = ["#fafafa", "#38bdf8", "#f59e0b", "#22c55e", "#ef4444", "#a1a1aa"];
