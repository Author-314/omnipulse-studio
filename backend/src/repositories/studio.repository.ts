import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type {
  ContentPerformanceItem,
  LivePulseBucket,
  Platform,
  ScheduledItem,
  SocialAccount,
  StudioDatabase,
} from "../types/studio.js";

const SAMPLE_MEDIA_ORIGIN = ["https://", "example.com", "/media"].join("");

function buildInitialBuckets(now: Date): LivePulseBucket[] {
  const buckets: LivePulseBucket[] = [];
  for (let i = 19; i >= 0; i--) {
    const t = new Date(now.getTime() - i * 3 * 60_000);
    const yt = 140 + ((i * 37) % 95);
    const ig = 95 + ((i * 29) % 75);
    const fb = 48 + ((i * 19) % 45);
    buckets.push({
      timestamp: t.toISOString(),
      label: t.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false }),
      youtube: yt,
      instagram: ig,
      facebook: fb,
      total: yt + ig + fb,
    });
  }
  return buckets;
}

function createSeedDatabase(): StudioDatabase {
  const now = new Date();
  const iso = now.toISOString();
  const accounts: SocialAccount[] = [
    {
      id: "acc_yt_main",
      platform: "youtube",
      handle: "@Author-314",
      displayName: "Author Documentary",
      externalId: "UC_AUTHOR_314_DOC",
      avatarColor: "#ff3b5c",
      status: "demo",
      followers: 42800,
      followersDelta28d: 3140,
      totalViews: 4820400,
      viewsLast48h: 64280,
      liveViewsPerMin: 24,
      watchHours28d: 18420,
      avgViewDurationSec: 39,
      engagementRatePct: 8.4,
      mediaCount: 118,
      lastSyncedAt: iso,
      createdAt: iso,
    },
    {
      id: "acc_yt_edits",
      platform: "youtube",
      handle: "@AUTHOREDITZ",
      displayName: "AUTHOREDITZ Shorts",
      externalId: "UC_AUTHOR_EDITZ_SHORTS",
      avatarColor: "#fb7185",
      status: "demo",
      followers: 28900,
      followersDelta28d: 4620,
      totalViews: 7190200,
      viewsLast48h: 91450,
      liveViewsPerMin: 36,
      watchHours28d: 12890,
      avgViewDurationSec: 27,
      engagementRatePct: 11.2,
      mediaCount: 164,
      lastSyncedAt: iso,
      createdAt: iso,
    },
    {
      id: "acc_ig_main",
      platform: "instagram",
      handle: "@author_314",
      displayName: "Author Reels",
      externalId: "IG_17841400314",
      avatarColor: "#f97316",
      status: "demo",
      followers: 31500,
      followersDelta28d: 2890,
      totalViews: 3640900,
      viewsLast48h: 53840,
      liveViewsPerMin: 19,
      watchHours28d: 9410,
      avgViewDurationSec: 31,
      engagementRatePct: 9.7,
      mediaCount: 142,
      lastSyncedAt: iso,
      createdAt: iso,
    },
    {
      id: "acc_fb_page",
      platform: "facebook",
      handle: "@AuthorStudioHQ",
      displayName: "Author Studio Page",
      externalId: "FB_1029384756",
      avatarColor: "#38bdf8",
      status: "demo",
      followers: 19400,
      followersDelta28d: 1480,
      totalViews: 1985300,
      viewsLast48h: 28610,
      liveViewsPerMin: 11,
      watchHours28d: 5320,
      avgViewDurationSec: 28,
      engagementRatePct: 6.8,
      mediaCount: 96,
      lastSyncedAt: iso,
      createdAt: iso,
    },
  ];

  const content: ContentPerformanceItem[] = [
    {
      id: "cnt_1",
      accountId: "acc_yt_main",
      accountHandle: "@Author-314",
      platform: "youtube",
      format: "short",
      title: "Why AI Agents Keep Breaking Production Databases",
      publishedAt: new Date(now.getTime() - 2 * 86400_000).toISOString(),
      durationSec: 44,
      views: 184200,
      engagedViews: 142900,
      stayedToWatchPct: 79.4,
      avgViewDurationSec: 38,
      watchHours: 1944,
      likes: 14820,
      comments: 612,
      shares: 2140,
      saves: 3420,
      topSource: "Shorts Feed",
    },
    {
      id: "cnt_2",
      accountId: "acc_yt_edits",
      accountHandle: "@AUTHOREDITZ",
      platform: "youtube",
      format: "short",
      title: "Solo Leveling Sung Jin-Woo Arise Beat Sync 4K",
      publishedAt: new Date(now.getTime() - 1 * 86400_000).toISOString(),
      durationSec: 29,
      views: 263400,
      engagedViews: 218500,
      stayedToWatchPct: 84.1,
      avgViewDurationSec: 28,
      watchHours: 2048,
      likes: 27400,
      comments: 940,
      shares: 4890,
      saves: 6210,
      topSource: "Shorts Feed",
    },
    {
      id: "cnt_3",
      accountId: "acc_ig_main",
      accountHandle: "@author_314",
      platform: "instagram",
      format: "short",
      title: "The Hidden Chip Behind Every Modern GPU Cluster",
      publishedAt: new Date(now.getTime() - 3 * 86400_000).toISOString(),
      durationSec: 41,
      views: 149800,
      engagedViews: 112400,
      stayedToWatchPct: 75.2,
      avgViewDurationSec: 34,
      watchHours: 1414,
      likes: 12940,
      comments: 438,
      shares: 3820,
      saves: 5190,
      topSource: "Reels Tab",
    },
    {
      id: "cnt_4",
      accountId: "acc_yt_main",
      accountHandle: "@Author-314",
      platform: "youtube",
      format: "video",
      title: "Inside Open-Source AI Models: Full Architecture Breakdown",
      publishedAt: new Date(now.getTime() - 6 * 86400_000).toISOString(),
      durationSec: 640,
      views: 92400,
      engagedViews: 68100,
      stayedToWatchPct: 68.5,
      avgViewDurationSec: 392,
      watchHours: 10061,
      likes: 6420,
      comments: 518,
      shares: 1290,
      saves: 2840,
      topSource: "Browse & Home",
    },
    {
      id: "cnt_5",
      accountId: "acc_fb_page",
      accountHandle: "@AuthorStudioHQ",
      platform: "facebook",
      format: "short",
      title: "How One Line of Code Took Down Global DNS",
      publishedAt: new Date(now.getTime() - 4 * 86400_000).toISOString(),
      durationSec: 38,
      views: 88300,
      engagedViews: 61200,
      stayedToWatchPct: 71.0,
      avgViewDurationSec: 29,
      watchHours: 711,
      likes: 5120,
      comments: 312,
      shares: 1940,
      saves: 980,
      topSource: "FB Reels Feed",
    },
    {
      id: "cnt_6",
      accountId: "acc_ig_main",
      accountHandle: "@author_314",
      platform: "instagram",
      format: "post",
      title: "5 Retention Hooks Every Tech Creator Should Steal (Carousel)",
      publishedAt: new Date(now.getTime() - 5 * 86400_000).toISOString(),
      durationSec: 0,
      views: 54200,
      engagedViews: 41800,
      stayedToWatchPct: 77.1,
      avgViewDurationSec: 22,
      watchHours: 331,
      likes: 6840,
      comments: 294,
      shares: 2410,
      saves: 4720,
      topSource: "Explore & Search",
    },
  ];

  const schedules: ScheduledItem[] = [
    {
      id: "sch_1",
      title: "How Quantum Encryption Breaks Today's VPNs",
      caption: "Most VPNs aren't ready for harvest-now-decrypt-later. Full breakdown in 42 seconds.",
      hashtags: "#tech #cybersecurity #ai #shorts #reels",
      format: "short",
      accountIds: ["acc_yt_main", "acc_ig_main", "acc_fb_page"],
      platforms: ["youtube", "instagram", "facebook"],
      mediaUrl: `${SAMPLE_MEDIA_ORIGIN}/quantum-vpn-45s.mp4`,
      scheduledAt: new Date(now.getTime() + 4 * 3600_000).toISOString(),
      timezone: "Asia/Kolkata",
      status: "scheduled",
      createdAt: iso,
      updatedAt: iso,
    },
    {
      id: "sch_2",
      title: "Manhwa Dark Fantasy Beat-Sync Edit #14",
      caption: "Turn up the volume for frame 0.",
      hashtags: "#manhwa #edit #shorts #authoreditz",
      format: "short",
      accountIds: ["acc_yt_edits", "acc_ig_main"],
      platforms: ["youtube", "instagram"],
      mediaUrl: `${SAMPLE_MEDIA_ORIGIN}/manhwa-edit-14.mp4`,
      scheduledAt: new Date(now.getTime() + 26 * 3600_000).toISOString(),
      timezone: "Asia/Kolkata",
      status: "scheduled",
      createdAt: iso,
      updatedAt: iso,
    },
  ];

  return {
    accounts,
    schedules,
    content,
    liveHistory: buildInitialBuckets(now),
    lastDelta: 168,
    lastSyncedAt: iso,
  };
}

export class StudioRepository {
  private db: StudioDatabase;
  private readonly filePath: string;

  constructor(dataFile?: string) {
    this.filePath = dataFile || path.resolve(process.cwd(), "data", "studio-db.json");
    this.db = this.load();
  }

  private load(): StudioDatabase {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, "utf8");
        const parsed = JSON.parse(raw) as StudioDatabase;
        if (Array.isArray(parsed.accounts) && Array.isArray(parsed.schedules)) {
          return parsed;
        }
      }
    } catch {
      // Fallback to fresh seed if local JSON is missing or corrupted
    }
    const seed = createSeedDatabase();
    this.persist(seed);
    return seed;
  }

  private persist(data: StudioDatabase = this.db): void {
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmp = `${this.filePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8");
    fs.renameSync(tmp, this.filePath);
  }

  getSnapshot(): StudioDatabase {
    return this.db;
  }

  listAccounts(platform?: Platform): SocialAccount[] {
    return platform ? this.db.accounts.filter((a) => a.platform === platform) : [...this.db.accounts];
  }

  findAccount(id: string): SocialAccount | undefined {
    return this.db.accounts.find((a) => a.id === id);
  }

  createAccount(input: {
    platform: Platform;
    handle: string;
    displayName: string;
    externalId: string;
    followers?: number;
  }): SocialAccount {
    const now = new Date().toISOString();
    const palette: Record<Platform, string> = {
      youtube: "#ff3b5c",
      instagram: "#f97316",
      facebook: "#38bdf8",
    };
    const account: SocialAccount = {
      id: `acc_${crypto.randomBytes(4).toString("hex")}`,
      platform: input.platform,
      handle: input.handle.startsWith("@") ? input.handle : `@${input.handle}`,
      displayName: input.displayName,
      externalId: input.externalId,
      avatarColor: palette[input.platform],
      status: "demo",
      followers: input.followers ?? 1200,
      followersDelta28d: Math.max(45, Math.round((input.followers ?? 1200) * 0.06)),
      totalViews: (input.followers ?? 1200) * 42,
      viewsLast48h: Math.max(480, Math.round((input.followers ?? 1200) * 0.9)),
      liveViewsPerMin: Math.max(2, Math.round((input.followers ?? 1200) / 1500)),
      watchHours28d: Math.max(120, Math.round((input.followers ?? 1200) * 0.25)),
      avgViewDurationSec: 32,
      engagementRatePct: 7.8,
      mediaCount: 12,
      lastSyncedAt: now,
      createdAt: now,
    };
    this.db.accounts.push(account);
    this.persist();
    return account;
  }

  updateAccount(
    id: string,
    patch: Partial<Pick<SocialAccount, "displayName" | "handle" | "status" | "externalId">>
  ): SocialAccount | undefined {
    const acc = this.db.accounts.find((a) => a.id === id);
    if (!acc) return undefined;
    Object.assign(acc, patch);
    this.persist();
    return acc;
  }

  deleteAccount(id: string): boolean {
    const before = this.db.accounts.length;
    this.db.accounts = this.db.accounts.filter((a) => a.id !== id);
    if (this.db.accounts.length === before) return false;
    this.persist();
    return true;
  }

  listSchedules(): ScheduledItem[] {
    return [...this.db.schedules].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  }

  findSchedule(id: string): ScheduledItem | undefined {
    return this.db.schedules.find((s) => s.id === id);
  }

  createSchedule(input: Omit<ScheduledItem, "id" | "createdAt" | "updatedAt">): ScheduledItem {
    const now = new Date().toISOString();
    const item: ScheduledItem = {
      ...input,
      id: `sch_${crypto.randomBytes(4).toString("hex")}`,
      createdAt: now,
      updatedAt: now,
    };
    this.db.schedules.push(item);
    this.persist();
    return item;
  }

  updateSchedule(id: string, patch: Partial<ScheduledItem>): ScheduledItem | undefined {
    const item = this.db.schedules.find((s) => s.id === id);
    if (!item) return undefined;
    Object.assign(item, patch, { updatedAt: new Date().toISOString() });
    this.persist();
    return item;
  }

  deleteSchedule(id: string): boolean {
    const before = this.db.schedules.length;
    this.db.schedules = this.db.schedules.filter((s) => s.id !== id);
    if (this.db.schedules.length === before) return false;
    this.persist();
    return true;
  }

  recordLiveSync(bucket: LivePulseBucket, deltaTotal: number): void {
    this.db.liveHistory.push(bucket);
    if (this.db.liveHistory.length > 30) {
      this.db.liveHistory = this.db.liveHistory.slice(-30);
    }
    this.db.lastDelta = deltaTotal;
    this.db.lastSyncedAt = bucket.timestamp;
    this.persist();
  }
}
