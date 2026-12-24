import type { Response } from "express";
import type { AppEnv } from "../config/env.js";
import type { StudioRepository } from "../repositories/studio.repository.js";
import type { LivePulseSnapshot, Platform, TrafficSourceMetric } from "../types/studio.js";

const MAX_SSE_CLIENTS = 50;

const SOURCE_TEMPLATES: Record<Platform, { key: string; label: string; weight: number; color: string; avgDur: number }[]> = {
  youtube: [
    { key: "yt_shorts_feed", label: "YouTube Shorts Feed", weight: 0.56, color: "#ff3b5c", avgDur: 34 },
    { key: "yt_browse", label: "Browse & Home", weight: 0.21, color: "#fb7185", avgDur: 48 },
    { key: "yt_search", label: "YouTube Search", weight: 0.14, color: "#fda4af", avgDur: 52 },
    { key: "yt_external", label: "External & Shares", weight: 0.09, color: "#f43f5e", avgDur: 29 },
  ],
  instagram: [
    { key: "ig_reels_tab", label: "Instagram Reels Tab", weight: 0.54, color: "#f97316", avgDur: 31 },
    { key: "ig_explore", label: "Explore & Search", weight: 0.24, color: "#fb923c", avgDur: 28 },
    { key: "ig_profile", label: "Profile & Direct Shares", weight: 0.14, color: "#fdba74", avgDur: 36 },
    { key: "ig_home", label: "Home Feed", weight: 0.08, color: "#ea580c", avgDur: 25 },
  ],
  facebook: [
    { key: "fb_reels", label: "Facebook Reels Feed", weight: 0.58, color: "#38bdf8", avgDur: 27 },
    { key: "fb_suggested", label: "Suggested For You", weight: 0.25, color: "#7dd3fc", avgDur: 24 },
    { key: "fb_shares", label: "Shares & Groups", weight: 0.17, color: "#0284c7", avgDur: 33 },
  ],
};

export class LiveSyncService {
  private timer: NodeJS.Timeout | null = null;
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private readonly clients = new Set<Response>();
  private lastPlatformDeltas: Record<Platform, number> = { youtube: 92, instagram: 48, facebook: 28 };

  constructor(
    private readonly repo: StudioRepository,
    private readonly env: AppEnv
  ) {}

  start(): void {
    if (this.timer) return;
    const ms = this.env.LIVE_SYNC_INTERVAL_SEC * 1000;
    this.timer = setInterval(() => {
      void this.syncNow();
    }, ms);
    this.heartbeatTimer = setInterval(() => {
      for (const res of this.clients) {
        res.write(": ping\n\n");
      }
    }, 25_000);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this.timer = null;
    this.heartbeatTimer = null;
    for (const res of this.clients) {
      res.end();
    }
    this.clients.clear();
  }

  subscribe(res: Response): boolean {
    if (this.clients.size >= MAX_SSE_CLIENTS) return false;
    this.clients.add(res);
    res.on("close", () => this.clients.delete(res));
    res.write(`event: pulse\ndata: ${JSON.stringify(this.getPulseSnapshot())}\n\n`);
    return true;
  }

  private async fetchLiveYouTubeViews(channelId: string): Promise<number | null> {
    if (!this.env.YOUTUBE_API_KEY || channelId.startsWith("UC_AUTHOR_")) return null;
    try {
      const url = new URL("https://www.googleapis.com/youtube/v3/channels");
      url.searchParams.set("part", "statistics");
      url.searchParams.set("id", channelId);
      url.searchParams.set("key", this.env.YOUTUBE_API_KEY);
      const resp = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (!resp.ok) return null;
      const data = (await resp.json()) as { items?: { statistics?: { viewCount?: string } }[] };
      const count = Number(data.items?.[0]?.statistics?.viewCount);
      return Number.isFinite(count) ? count : null;
    } catch {
      return null;
    }
  }

  async syncNow(): Promise<LivePulseSnapshot> {
    const now = new Date();
    const iso = now.toISOString();
    const intervalMin = this.env.LIVE_SYNC_INTERVAL_SEC / 60;
    const deltas: Record<Platform, number> = { youtube: 0, instagram: 0, facebook: 0 };

    for (const acc of this.repo.getSnapshot().accounts) {
      if (acc.status === "paused") continue;
      let delta = 0;

      if (acc.platform === "youtube") {
        const liveTotal = await this.fetchLiveYouTubeViews(acc.externalId);
        if (liveTotal !== null && liveTotal >= acc.totalViews) {
          delta = liveTotal - acc.totalViews;
          acc.totalViews = liveTotal;
          acc.status = "live";
        }
      }

      if (delta === 0) {
        const jitter = 0.8 + ((now.getMinutes() * 7 + acc.id.length * 13) % 45) / 100;
        delta = Math.max(1, Math.round(acc.liveViewsPerMin * intervalMin * jitter));
        acc.totalViews += delta;
      }

      acc.viewsLast48h += delta;
      acc.lastSyncedAt = iso;
      deltas[acc.platform] += delta;
    }

    for (const item of this.repo.getSnapshot().schedules) {
      if (item.status === "scheduled" && new Date(item.scheduledAt).getTime() <= now.getTime()) {
        // This demo has no provider transport. Never report a successful delivery.
        item.status = "failed";
        delete item.publishedAt;
        item.updatedAt = iso;
      }
    }

    const totalDelta = deltas.youtube + deltas.instagram + deltas.facebook;
    this.lastPlatformDeltas = deltas;
    this.repo.recordLiveSync(
      {
        timestamp: iso,
        label: now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false }),
        youtube: deltas.youtube,
        instagram: deltas.instagram,
        facebook: deltas.facebook,
        total: totalDelta,
      },
      totalDelta
    );

    const snapshot = this.getPulseSnapshot();
    const payload = `event: pulse\ndata: ${JSON.stringify(snapshot)}\n\n`;
    for (const client of this.clients) {
      try {
        client.write(payload);
      } catch {
        this.clients.delete(client);
      }
    }
    return snapshot;
  }

  getPulseSnapshot(accountId?: string): LivePulseSnapshot {
    const db = this.repo.getSnapshot();
    const filtered = accountId && accountId !== "all"
      ? db.accounts.filter((a) => a.id === accountId)
      : db.accounts;

    const byPlatform: LivePulseSnapshot["byPlatform"] = {
      youtube: { views48h: 0, delta: this.lastPlatformDeltas.youtube, accounts: 0 },
      instagram: { views48h: 0, delta: this.lastPlatformDeltas.instagram, accounts: 0 },
      facebook: { views48h: 0, delta: this.lastPlatformDeltas.facebook, accounts: 0 },
    };

    const liveSources: TrafficSourceMetric[] = [];
    let totalLiveViews48h = 0;

    for (const acc of filtered) {
      byPlatform[acc.platform].views48h += acc.viewsLast48h;
      byPlatform[acc.platform].accounts += 1;
      totalLiveViews48h += acc.viewsLast48h;

      for (const tpl of SOURCE_TEMPLATES[acc.platform]) {
        const views = Math.round(acc.viewsLast48h * tpl.weight);
        const liveDelta = Math.max(1, Math.round(acc.liveViewsPerMin * tpl.weight * 1.5));
        liveSources.push({
          key: `${acc.id}_${tpl.key}`,
          label: tpl.label,
          platform: acc.platform,
          accountId: acc.id,
          views,
          liveDelta,
          sharePct: 0,
          avgDurationSec: tpl.avgDur,
          color: tpl.color,
        });
      }
    }

    const merged = new Map<string, TrafficSourceMetric>();
    for (const src of liveSources) {
      const k = `${src.platform}:${src.label}`;
      const existing = merged.get(k);
      if (existing) {
        existing.views += src.views;
        existing.liveDelta += src.liveDelta;
      } else {
        merged.set(k, { ...src, key: k });
      }
    }
    const aggregatedSources = [...merged.values()]
      .map((s) => ({
        ...s,
        sharePct: totalLiveViews48h > 0 ? Number(((s.views / totalLiveViews48h) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.views - a.views);

    const syncedAt = db.lastSyncedAt;
    const nextSyncAt = new Date(new Date(syncedAt).getTime() + this.env.LIVE_SYNC_INTERVAL_SEC * 1000).toISOString();

    return {
      syncedAt,
      nextSyncAt,
      intervalSec: this.env.LIVE_SYNC_INTERVAL_SEC,
      totalLiveViews48h,
      deltaSinceLastSync: db.lastDelta,
      byPlatform,
      buckets60m: db.liveHistory.slice(-20),
      liveSources: aggregatedSources,
      activeAccounts: filtered.map((a) => ({
        id: a.id,
        platform: a.platform,
        handle: a.handle,
        displayName: a.displayName,
        status: a.status,
        followers: a.followers,
        viewsLast48h: a.viewsLast48h,
        liveViewsPerMin: a.liveViewsPerMin,
        lastSyncedAt: a.lastSyncedAt,
      })),
    };
  }
}

