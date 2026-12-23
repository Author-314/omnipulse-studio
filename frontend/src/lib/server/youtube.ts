import { INTERVAL_SEC, fetchWithTimeout, isoDateDaysAgo } from "./cookies";
import { getSupabaseConfig } from "./supabase";
import type { ConnectedAccount, LiveTrackingStats, Platform } from "./types";

export async function queryYouTubeAnalytics(
  accessToken: string,
  params: Record<string, string>
): Promise<{ rows: (string | number)[][]; error?: string }> {
  const qs = new URLSearchParams({ ids: "channel==MINE", ...params }).toString();
  try {
    const res = await fetchWithTimeout(
      `https://youtubeanalytics.googleapis.com/v2/reports?${qs}`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
      7000
    );
    if (!res.ok) {
      const errJson = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
      return {
        rows: [],
        error: errJson?.error?.message || `YouTube Analytics API HTTP ${res.status}`,
      };
    }
    const json = (await res.json()) as { rows?: (string | number)[][] };
    return { rows: json.rows || [] };
  } catch (e) {
    return { rows: [], error: e instanceof Error ? e.message : "Analytics fetch failed" };
  }
}

export async function fetchRealYouTubeChannels(
  accessToken: string,
  existing: ConnectedAccount[]
): Promise<{ accounts: ConnectedAccount[]; synced: boolean; error?: string }> {
  const accounts = [...existing];
  try {
    const ytRes = await fetchWithTimeout(
      "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true",
      { headers: { Authorization: `Bearer ${accessToken}` } },
      7000
    );
    if (!ytRes.ok) {
      const errJson = (await ytRes.json().catch(() => ({}))) as {
        error?: { message?: string };
      };
      return {
        accounts,
        synced: false,
        error:
          errJson?.error?.message ||
          `YouTube Data API returned HTTP ${ytRes.status}. Make sure YouTube Data API v3 is enabled in Google Cloud Console.`,
      };
    }
    const ytJson = (await ytRes.json()) as {
      items?: Array<{
        id: string;
        snippet?: {
          title?: string;
          customUrl?: string;
          thumbnails?: {
            default?: { url?: string };
            medium?: { url?: string };
            high?: { url?: string };
          };
        };
        statistics?: {
          subscriberCount?: string;
          viewCount?: string;
          videoCount?: string;
        };
      }>;
    };
    const items = ytJson.items || [];
    if (items.length === 0) {
      return {
        accounts,
        synced: true,
        error: "No YouTube channel found on this Google account yet.",
      };
    }

    // YouTube Analytics API has a 24-48h reporting lag; query last 7 days and sum latest 2 available days
    let recent48hViews = 0;
    const recentReport = await queryYouTubeAnalytics(accessToken, {
      startDate: isoDateDaysAgo(7),
      endDate: isoDateDaysAgo(0),
      dimensions: "day",
      metrics: "views",
      sort: "day",
    });
    if (recentReport.rows.length > 0) {
      recent48hViews = recentReport.rows
        .slice(-2)
        .reduce((sum, r) => sum + Number(r[1] || 0), 0);
    }

    const nowIso = new Date().toISOString();
    for (const ch of items) {
      if (!ch.id) continue;
      const followers = Number(ch.statistics?.subscriberCount || 0);
      const totalViews = Number(ch.statistics?.viewCount || 0);
      const videoCount = Number(ch.statistics?.videoCount || 0);
      const idx = accounts.findIndex((a) => a.externalId === ch.id);

      const avatarUrl =
        ch.snippet?.thumbnails?.medium?.url ||
        ch.snippet?.thumbnails?.high?.url ||
        ch.snippet?.thumbnails?.default?.url;
      const updatedAcc: ConnectedAccount = {
        id: idx >= 0 ? accounts[idx].id : `acc_yt_${ch.id.slice(0, 10)}`,
        platform: "youtube",
        handle: ch.snippet?.customUrl || `@${(ch.snippet?.title || "channel").replace(/\s+/g, "")}`,
        displayName: ch.snippet?.title || "YouTube Channel",
        externalId: ch.id,
        avatarUrl,
        status: idx >= 0 ? accounts[idx].status : "live",
        followers,
        totalViews,
        videoCount,
        viewsLast48h: recent48hViews,
        liveViewsPerMin: recent48hViews > 0 ? Number((recent48hViews / 2880).toFixed(2)) : 0,
        engagementRatePct: 0,
        permissions: ["upload", "edit", "delete", "analytics"],
        lastSyncedAt: nowIso,
      };

      if (idx >= 0) {
        accounts[idx] = updatedAcc;
      } else {
        accounts.unshift(updatedAcc);
      }
    }
    return { accounts, synced: true };
  } catch (e) {
    return {
      accounts,
      synced: false,
      error: e instanceof Error ? e.message : "Failed to sync YouTube channel",
    };
  }
}

export function buildPulse(
  accounts: ConnectedAccount[],
  accountId = "all",
  dailyVelocity: Array<{ label: string; youtube: number; instagram: number; facebook: number; total: number }> = [],
  realSources: Array<{
    key: string;
    label: string;
    platform: Platform;
    views: number;
    liveDelta: number;
    sharePct: number;
    avgDurationSec: number;
    color: string;
  }> = [],
  liveTracking?: LiveTrackingStats
) {
  const filtered =
    accountId && accountId !== "all"
      ? accounts.filter((a) => a.id === accountId)
      : accounts;
  const active = filtered.length > 0 ? filtered : accounts;

  const byPlatform: Record<Platform, { views48h: number; totalViews: number; delta: number; accounts: number }> = {
    youtube: { views48h: 0, totalViews: 0, delta: 0, accounts: 0 },
    instagram: { views48h: 0, totalViews: 0, delta: 0, accounts: 0 },
    facebook: { views48h: 0, totalViews: 0, delta: 0, accounts: 0 },
  };

  let totalLiveViews48h = 0;
  let totalChannelViews = 0;
  let totalFollowers = 0;
  for (const acc of active) {
    totalLiveViews48h += acc.viewsLast48h;
    totalChannelViews += acc.totalViews || 0;
    totalFollowers += acc.followers || 0;
    byPlatform[acc.platform].views48h += acc.viewsLast48h;
    byPlatform[acc.platform].totalViews += acc.totalViews || 0;
    byPlatform[acc.platform].delta += acc.liveViewsPerMin;
    byPlatform[acc.platform].accounts += 1;
  }

  const now = Date.now();
  const buckets60m = Array.from({ length: 12 }, (_, idx) => {
    const minsAgo = (11 - idx) * 5;
    const yt = byPlatform.youtube.views48h > 0 ? Math.round(byPlatform.youtube.views48h / 576) : 0;
    const ig = byPlatform.instagram.views48h > 0 ? Math.round(byPlatform.instagram.views48h / 576) : 0;
    const fb = byPlatform.facebook.views48h > 0 ? Math.round(byPlatform.facebook.views48h / 576) : 0;
    return {
      label: minsAgo === 0 ? "Now" : `-${minsAgo}m`,
      youtube: yt,
      instagram: ig,
      facebook: fb,
      total: yt + ig + fb,
    };
  });

  const liveSources =
    totalLiveViews48h > 0
      ? ([
          byPlatform.youtube.views48h > 0
            ? {
                key: "yt_channel",
                label: "YouTube Channel & Shorts",
                platform: "youtube" as Platform,
                views: byPlatform.youtube.views48h,
                liveDelta: byPlatform.youtube.delta,
                sharePct: Math.round((byPlatform.youtube.views48h / totalLiveViews48h) * 100),
                avgDurationSec: 0,
                color: "#ff3b5c",
              }
            : null,
          byPlatform.instagram.views48h > 0
            ? {
                key: "ig_reels",
                label: "Instagram Reels & Profile",
                platform: "instagram" as Platform,
                views: byPlatform.instagram.views48h,
                liveDelta: byPlatform.instagram.delta,
                sharePct: Math.round((byPlatform.instagram.views48h / totalLiveViews48h) * 100),
                avgDurationSec: 0,
                color: "#f97316",
              }
            : null,
          byPlatform.facebook.views48h > 0
            ? {
                key: "fb_page",
                label: "Facebook Page & Reels",
                platform: "facebook" as Platform,
                views: byPlatform.facebook.views48h,
                liveDelta: byPlatform.facebook.delta,
                sharePct: Math.round((byPlatform.facebook.views48h / totalLiveViews48h) * 100),
                avgDurationSec: 0,
                color: "#38bdf8",
              }
            : null,
        ].filter(Boolean) as Array<{
          key: string;
          label: string;
          platform: Platform;
          views: number;
          liveDelta: number;
          sharePct: number;
          avgDurationSec: number;
          color: string;
        }>)
      : [];

  const emptyBuckets = Array.from({ length: 12 }, (_, idx) => {
    const minsAgo = (11 - idx) * 5;
    return {
      label: minsAgo === 0 ? "Now" : `-${minsAgo}m`,
      youtube: 0,
      instagram: 0,
      facebook: 0,
      total: 0,
    };
  });

  return {
    syncedAt: new Date(now).toISOString(),
    nextSyncAt: new Date(now + INTERVAL_SEC * 1000).toISOString(),
    intervalSec: INTERVAL_SEC,
    totalLiveViews48h,
    totalChannelViews,
    totalFollowers,
    deltaSinceLastSync: 0,
    byPlatform,
    buckets60m: liveTracking ? liveTracking.buckets60m : emptyBuckets,
    dailyVelocity,
    liveTracking: liveTracking || {
      enabled: Boolean(getSupabaseConfig()),
      snapshotCount: 0,
      trackingSince: null,
      lastSnapshotAt: null,
      viewsLast60m: 0,
      viewsLast48hSnapshot: 0,
      viewsPerMin: 0,
      viewsPerSec: 0,
      buckets60m: emptyBuckets,
    },
    liveSources: realSources.length > 0 ? realSources : liveSources,
    activeAccounts: accounts,
  };
}
