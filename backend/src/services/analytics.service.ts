import { sanitizeCsvCell } from "../middleware/security.js";
import type { StudioRepository } from "../repositories/studio.repository.js";
import type { LiveSyncService } from "./liveSync.service.js";
import type {
  AnalyticsDeskResponse,
  ContentFormat,
  DailyAnalyticsPoint,
  DateRangeKey,
  Platform,
  PlatformFilter,
} from "../types/studio.js";

const RANGE_DAYS: Record<DateRangeKey, number> = { "7d": 7, "28d": 28, "90d": 90, "365d": 365 };

export class AnalyticsService {
  constructor(
    private readonly repo: StudioRepository,
    private readonly liveSync: LiveSyncService
  ) {}

  getDesk(params: {
    range: DateRangeKey;
    platform: PlatformFilter;
    accountId: string;
    format: "all" | ContentFormat;
  }): AnalyticsDeskResponse {
    const db = this.repo.getSnapshot();
    const days = RANGE_DAYS[params.range];

    const accounts = db.accounts.filter((a) => {
      if (params.platform !== "all" && a.platform !== params.platform) return false;
      if (params.accountId !== "all" && a.id !== params.accountId) return false;
      return true;
    });

    const accountIds = new Set(accounts.map((a) => a.id));
    const topContent = db.content
      .filter((c) => {
        if (!accountIds.has(c.accountId)) return false;
        if (params.format !== "all" && c.format !== params.format) return false;
        return true;
      })
      .sort((a, b) => b.views - a.views);

    const now = new Date();
    const scale = days / 28;
    const ytBase = accounts.filter((a) => a.platform === "youtube").reduce((s, a) => s + a.viewsLast48h / 2, 0);
    const igBase = accounts.filter((a) => a.platform === "instagram").reduce((s, a) => s + a.viewsLast48h / 2, 0);
    const fbBase = accounts.filter((a) => a.platform === "facebook").reduce((s, a) => s + a.viewsLast48h / 2, 0);

    const timeline: DailyAnalyticsPoint[] = [];
    let ytTotal = 0;
    let igTotal = 0;
    let fbTotal = 0;

    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 86400_000);
      const wave = 0.82 + 0.34 * Math.sin(i * 0.55) + 0.14 * Math.cos(i * 0.23);
      const youtube = Math.round(ytBase * wave);
      const instagram = Math.round(igBase * (0.85 + 0.3 * Math.cos(i * 0.48)));
      const facebook = Math.round(fbBase * (0.8 + 0.28 * Math.sin(i * 0.37 + 1)));
      const total = youtube + instagram + facebook;
      ytTotal += youtube;
      igTotal += instagram;
      fbTotal += facebook;

      timeline.push({
        date: d.toISOString().slice(0, 10),
        label: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        youtube,
        instagram,
        facebook,
        total,
        watchHours: Math.round((total * 31) / 3600),
        engagement: Math.round(total * 0.089),
      });
    }

    const totalViews = ytTotal + igTotal + fbTotal;
    const makePlatformSummary = (p: Platform, views: number) => {
      const list = accounts.filter((a) => a.platform === p);
      return {
        views,
        sharePct: totalViews > 0 ? Number(((views / totalViews) * 100).toFixed(1)) : 0,
        watchHours: Math.round(list.reduce((s, a) => s + a.watchHours28d * scale, 0)),
        followers: list.reduce((s, a) => s + a.followers, 0),
        engagementRatePct: list.length
          ? Number((list.reduce((s, a) => s + a.engagementRatePct, 0) / list.length).toFixed(1))
          : 0,
        avgStayPct: p === "youtube" ? 81.2 : p === "instagram" ? 76.4 : 71.0,
        accounts: list.length,
      };
    };

    const pulse = this.liveSync.getPulseSnapshot(params.accountId);
    const trafficSources = pulse.liveSources.filter(
      (s) => params.platform === "all" || s.platform === params.platform
    );

    const followersTotal = accounts.reduce((s, a) => s + a.followers, 0);
    const followersNet = Math.round(accounts.reduce((s, a) => s + a.followersDelta28d * scale, 0));
    const watchHours = Math.round(accounts.reduce((s, a) => s + a.watchHours28d * scale, 0));
    const avgDurationSec = accounts.length
      ? Math.round(accounts.reduce((s, a) => s + a.avgViewDurationSec, 0) / accounts.length)
      : 0;
    const engagementRatePct = accounts.length
      ? Number((accounts.reduce((s, a) => s + a.engagementRatePct, 0) / accounts.length).toFixed(1))
      : 0;

    return {
      range: params.range,
      platform: params.platform,
      accountId: params.accountId,
      format: params.format,
      generatedAt: now.toISOString(),
      kpis: {
        totalViews,
        viewsDeltaPct: 14.8,
        engagedViews: Math.round(totalViews * 0.77),
        watchHours,
        followersTotal,
        followersNet,
        avgStayPct: 77.9,
        avgDurationSec,
        engagementRatePct,
      },
      platformBreakdown: {
        youtube: makePlatformSummary("youtube", ytTotal),
        instagram: makePlatformSummary("instagram", igTotal),
        facebook: makePlatformSummary("facebook", fbTotal),
      },
      timeline,
      trafficSources,
      retentionCurve: [
        { label: "0s", pct: 100, benchmark: 100 },
        { label: "3s", pct: 84, benchmark: 74 },
        { label: "10s", pct: 73, benchmark: 61 },
        { label: "20s", pct: 65, benchmark: 49 },
        { label: "30s", pct: 58, benchmark: 41 },
        { label: "End", pct: 51, benchmark: 34 },
      ],
      topContent,
      accounts: db.accounts,
    };
  }

  exportDeskCsv(params: {
    range: DateRangeKey;
    platform: PlatformFilter;
    accountId: string;
    format: "all" | ContentFormat;
  }): string {
    const desk = this.getDesk(params);
    const header = ["Date", "YouTube Views", "Instagram Views", "Facebook Views", "Total Views", "Watch Hours", "Engagements"];
    const rows = desk.timeline.map((row) =>
      [row.date, row.youtube, row.instagram, row.facebook, row.total, row.watchHours, row.engagement]
        .map(sanitizeCsvCell)
        .join(",")
    );
    return [header.map(sanitizeCsvCell).join(","), ...rows].join("\n");
  }
}
