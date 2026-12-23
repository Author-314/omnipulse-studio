import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Platform = "youtube" | "instagram" | "facebook";
type ContentFormat = "short" | "video" | "post";

interface SessionUser {
  id: string;
  name: string;
  email: string;
  picture?: string;
  provider: "google" | "meta";
  scopes?: string[];
  exp: number;
}

interface OAuthTokens {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
  scope: string;
}

interface ConnectedAccount {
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

interface ScheduledPost {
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

const SESSION_COOKIE = "omnipulse_session";
const STATE_COOKIE = "omnipulse_oauth_state";
const META_STATE_COOKIE = "omnipulse_meta_state";
const IG_STATE_COOKIE = "omnipulse_ig_state";
const TOKEN_COOKIE = "omnipulse_yt_token";
const META_TOKEN_COOKIE = "omnipulse_meta_token";
const IG_TOKEN_COOKIE = "omnipulse_ig_token";
const ACCOUNTS_COOKIE = "omnipulse_accounts";
const SCHEDULES_COOKIE = "omnipulse_schedules";
const SESSION_TTL_SEC = 60 * 60 * 24 * 7;
const INTERVAL_SEC = 60;

const YOUTUBE_SCOPES = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/youtube",
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube.force-ssl",
  "https://www.googleapis.com/auth/yt-analytics.readonly",
].join(" ");

const META_IG_SCOPES = [
  "instagram_basic",
  "instagram_manage_insights",
  "instagram_content_publish",
  "pages_show_list",
  "pages_read_engagement",
].join(",");

const META_FB_SCOPES = [
  "pages_show_list",
  "pages_read_engagement",
  "pages_manage_posts",
  "read_insights",
].join(",");

const IG_DIRECT_SCOPES = [
  "instagram_business_basic",
  "instagram_business_manage_insights",
  "instagram_business_content_publish",
].join(",");

const fallbackSecret = crypto.randomBytes(32).toString("hex");

function getSecret(): string {
  return process.env.SESSION_SECRET || fallbackSecret;
}

function signToken(payload: object, secret: string): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${sig}`;
}

function verifyToken<T>(token: string | undefined, secret: string): T | null {
  if (!token || !token.includes(".")) return null;
  const [body, sig] = token.split(".", 2);
  if (!body || !sig) return null;
  const expected = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}

function getOrigin(req: NextRequest): string {
  const proto = req.headers.get("x-forwarded-proto") || "https";
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  if (host) return `${proto}://${host}`;
  return req.nextUrl.origin;
}

function getRedirectUri(req: NextRequest): string {
  return process.env.GOOGLE_REDIRECT_URI || `${getOrigin(req)}/api/auth/google/callback`;
}

function isGoogleConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

function getMetaRedirectUri(req: NextRequest): string {
  return process.env.META_REDIRECT_URI || `${getOrigin(req)}/api/auth/meta/callback`;
}

const DEFAULT_IG_UNIFIED_CONFIG_ID = "2202486907308054";

function getInstagramUnifiedConfigId(): string {
  return process.env.META_IG_CONFIG_ID || DEFAULT_IG_UNIFIED_CONFIG_ID;
}

function isMetaConfigured(): boolean {
  return Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET);
}

function getInstagramRedirectUri(req: NextRequest): string {
  return process.env.INSTAGRAM_REDIRECT_URI || `${getOrigin(req)}/api/auth/instagram/callback`;
}

function isInstagramConfigured(): boolean {
  return Boolean(process.env.INSTAGRAM_APP_ID && process.env.INSTAGRAM_APP_SECRET);
}

function readSession(req: NextRequest): SessionUser | null {
  const raw = req.cookies.get(SESSION_COOKIE)?.value;
  const parsed = verifyToken<SessionUser>(raw, getSecret());
  if (!parsed || parsed.exp < Date.now()) return null;
  return parsed;
}

function readTokenCookie(req: NextRequest): OAuthTokens | null {
  const raw = req.cookies.get(TOKEN_COOKIE)?.value;
  return verifyToken<OAuthTokens>(raw, getSecret());
}

interface MetaTokenPayload {
  accessToken: string;
  expiresAt?: number;
  scope?: string;
}

function readMetaTokenCookie(req: NextRequest): MetaTokenPayload | null {
  const raw = req.cookies.get(META_TOKEN_COOKIE)?.value;
  const parsed = verifyToken<MetaTokenPayload>(raw, getSecret());
  if (!parsed?.accessToken) return null;
  if (parsed.expiresAt && parsed.expiresAt < Date.now()) return null;
  return parsed;
}

interface IgMediaParsed {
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

async function fetchInstagramAccountMetrics(
  igId: string,
  accessToken: string,
  limit = 50
): Promise<{
  totalViews: number;
  viewsLast48h: number;
  engagementRatePct: number;
  mediaCount: number;
  media: IgMediaParsed[];
  error?: string;
}> {
  type InsightRow = { name?: string; values?: Array<{ value?: number }>; total_value?: { value?: number } };
  const parseInsightMap = (insData?: InsightRow[]) => {
    const out: Record<string, number> = {};
    for (const row of insData || []) {
      if (!row?.name) continue;
      const val = Number(row.total_value?.value ?? row.values?.[0]?.value ?? 0);
      if (Number.isFinite(val)) out[row.name] = val;
    }
    return out;
  };

  type RawIgMedia = {
    id: string;
    caption?: string;
    media_type?: string;
    media_product_type?: string;
    thumbnail_url?: string;
    media_url?: string;
    permalink?: string;
    timestamp?: string;
    like_count?: number;
    comments_count?: number;
    insights?: { data?: InsightRow[] };
  };

  const graphBase = "https://graph.facebook.com/v22.0";
  const baseFields = "id,caption,media_type,media_product_type,thumbnail_url,media_url,permalink,timestamp,like_count,comments_count";
  let items: RawIgMedia[] = [];
  let mediaErr: string | undefined;
  let insightErr: string | undefined;

  // Try nested media insights first (single fast round-trip on Graph API v22.0)
  const nestedFields = `${baseFields},insights.metric(views,reach,saved,shares)`;
  let mRes = await fetchWithTimeout(
    `${graphBase}/${encodeURIComponent(igId)}/media?fields=${encodeURIComponent(nestedFields)}&limit=${limit}&access_token=${encodeURIComponent(accessToken)}`,
    undefined,
    9000
  );

  if (mRes.ok) {
    const mJson = (await mRes.json().catch(() => ({ data: [] }))) as { data?: RawIgMedia[] };
    items = mJson.data || [];
  } else {
    // Fallback: fetch media list without nested insights, then query per-media insights safely
    mRes = await fetchWithTimeout(
      `${graphBase}/${encodeURIComponent(igId)}/media?fields=${encodeURIComponent(baseFields)}&limit=${limit}&access_token=${encodeURIComponent(accessToken)}`,
      undefined,
      9000
    );
    if (mRes.ok) {
      const mJson = (await mRes.json().catch(() => ({ data: [] }))) as { data?: RawIgMedia[] };
      items = mJson.data || [];
    } else {
      const eBody = (await mRes.json().catch(() => ({}))) as { error?: { message?: string } };
      mediaErr = eBody?.error?.message || `HTTP ${mRes.status}`;
    }
  }

  const missingInsights = items.filter((m) => !m.insights?.data?.length).slice(0, 35);
  if (missingInsights.length > 0) {
    await Promise.all(
      missingInsights.map(async (item) => {
        const metricSets = ["views,reach,saved,shares", "views,reach", "views", "plays,reach"];
        for (const metrics of metricSets) {
          try {
            const iRes = await fetchWithTimeout(
              `${graphBase}/${encodeURIComponent(item.id)}/insights?metric=${encodeURIComponent(metrics)}&access_token=${encodeURIComponent(accessToken)}`,
              undefined,
              6000
            );
            if (iRes.ok) {
              const iJson = (await iRes.json().catch(() => ({ data: [] }))) as { data?: InsightRow[] };
              if (Array.isArray(iJson.data) && iJson.data.length > 0) {
                item.insights = { data: iJson.data };
                return;
              }
            } else if (!insightErr) {
              const eBody = (await iRes.json().catch(() => ({}))) as { error?: { message?: string } };
              if (eBody?.error?.message) insightErr = eBody.error.message;
            }
          } catch {
            // try next metric set
          }
        }
      })
    );
  }

  // Account-level views over last 28d (Meta v22.0 unified views / total_views)
  let accountViews28d = 0;
  let accInsErr: string | undefined;
  try {
    const until = Math.floor(Date.now() / 1000);
    const since = until - 28 * 86400;
    for (const accMetric of ["views", "total_views"]) {
      const accInsRes = await fetchWithTimeout(
        `${graphBase}/${encodeURIComponent(igId)}/insights?metric=${accMetric}&period=day&metric_type=total_value&since=${since}&until=${until}&access_token=${encodeURIComponent(accessToken)}`,
        undefined,
        6000
      );
      if (accInsRes.ok) {
        const accInsJson = (await accInsRes.json().catch(() => ({ data: [] }))) as { data?: InsightRow[] };
        const vRow = (accInsJson.data || []).find((d) => d.name === accMetric);
        const val = Number(
          vRow?.total_value?.value ??
            (vRow?.values || []).reduce((s, p) => s + Number(p.value || 0), 0)
        );
        if (val > 0) {
          accountViews28d = val;
          break;
        }
      } else if (!accInsErr) {
        const eBody = (await accInsRes.json().catch(() => ({}))) as { error?: { message?: string } };
        if (eBody?.error?.message) accInsErr = eBody.error.message;
      }
    }
  } catch {
    // ignore
  }

  const errMsg = mediaErr || (items.every((m) => !m.insights?.data?.length) ? insightErr || accInsErr : undefined);

  const nowMs = Date.now();
  const parsed: IgMediaParsed[] = items.map((m, idx) => {
    const ins = parseInsightMap(m.insights?.data);
    const views = Number(ins.views ?? ins.total_views ?? ins.plays ?? ins.impressions ?? 0);
    const reach = Number(ins.reach ?? 0);
    const saved = Number(ins.saved ?? 0);
    const shares = Number(ins.shares ?? 0);
    const likes = Number(m.like_count ?? 0);
    const comments = Number(m.comments_count ?? 0);
    const isReel = m.media_product_type === "REELS" || m.media_type === "VIDEO";
    const tsMs = m.timestamp ? new Date(m.timestamp).getTime() : 0;
    const cleanCaption = (m.caption || "").replace(/\s+/g, " ").trim();
    const title = cleanCaption ? cleanCaption.slice(0, 90) : `${isReel ? "Instagram Reel" : "Instagram Post"} ${idx + 1}`;
    return {
      id: m.id,
      title,
      format: isReel ? "short" : "post",
      durationLabel: isReel ? "Reel" : m.media_type === "CAROUSEL_ALBUM" ? "Carousel" : "Post",
      publishedAt: m.timestamp
        ? new Date(m.timestamp).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
          })
        : "—",
      timestampMs: tsMs,
      views,
      engagedViews: reach || views,
      watchHours: 0,
      subscribersDelta: 0,
      avgViewPct: views > 0 ? Number((((likes + comments + shares + saved) / views) * 100).toFixed(1)) : 0,
      likes,
      comments,
      shares,
      saved,
      reach,
      permalink: m.permalink,
      platform: "instagram",
      thumbnailUrl: m.thumbnail_url || m.media_url,
      thumbGradient: [PALETTE[idx % PALETTE.length], "#0f172a"],
      live48hBars: Array(16).fill(0),
      live60mBars: Array(12).fill(0),
      live48hViews: views,
      live60mViews: 0,
    };
  });

  const mediaViewsSum = parsed.reduce((s, m) => s + m.views, 0);
  const totalViews = Math.max(mediaViewsSum, accountViews28d);
  const viewsLast48h = parsed
    .filter((m) => m.timestampMs > 0 && nowMs - m.timestampMs <= 48 * 3600 * 1000)
    .reduce((s, m) => s + m.views, 0);
  const totalInteractions = parsed.reduce((s, m) => s + m.likes + m.comments + m.shares + m.saved, 0);
  const engagementRatePct =
    totalViews > 0 ? Number(((totalInteractions / totalViews) * 100).toFixed(2)) : 0;

  return {
    totalViews,
    viewsLast48h,
    engagementRatePct,
    mediaCount: parsed.length,
    media: parsed,
    error: errMsg,
  };
}

async function refreshMetaAccounts(
  req: NextRequest,
  accounts: ConnectedAccount[]
): Promise<{ accounts: ConnectedAccount[]; error?: string }> {
  const igAccounts = accounts.filter((a) => a.platform === "instagram" && a.externalId);
  if (igAccounts.length === 0) return { accounts };
  const metaTok = readMetaTokenCookie(req);
  if (!metaTok?.accessToken) {
    return {
      accounts,
      error: "Instagram token cookie missing or expired. Reconnect Instagram on /accounts to scrape views.",
    };
  }

  const updatedMap = new Map<string, Partial<ConnectedAccount>>();
  let firstErr: string | undefined;
  await Promise.all(
    igAccounts.slice(0, 4).map(async (acc) => {
      try {
        const [profRes, metrics] = await Promise.all([
          fetchWithTimeout(
            `https://graph.facebook.com/v22.0/${encodeURIComponent(acc.externalId)}?fields=id,username,name,profile_picture_url,followers_count,media_count&access_token=${encodeURIComponent(metaTok.accessToken)}`,
            undefined,
            6000
          ),
          fetchInstagramAccountMetrics(acc.externalId, metaTok.accessToken, 50),
        ]);
        if (metrics.error && !firstErr) firstErr = `Instagram insights: ${metrics.error}`;
        const patch: Partial<ConnectedAccount> = {
          totalViews: metrics.totalViews,
          viewsLast48h: metrics.viewsLast48h,
          engagementRatePct: metrics.engagementRatePct,
          lastSyncedAt: new Date().toISOString(),
        };
        if (profRes.ok) {
          const prof = (await profRes.json().catch(() => null)) as {
            username?: string;
            name?: string;
            profile_picture_url?: string;
            followers_count?: number;
            media_count?: number;
          } | null;
          if (prof) {
            if (typeof prof.followers_count === "number") patch.followers = prof.followers_count;
            if (typeof prof.media_count === "number") patch.videoCount = prof.media_count;
            if (prof.username) patch.handle = `@${prof.username}`;
            if (prof.name) patch.displayName = prof.name;
            if (prof.profile_picture_url) patch.avatarUrl = prof.profile_picture_url;
          }
        }
        updatedMap.set(acc.id, patch);
      } catch {
        // leave existing account untouched on transient error
      }
    })
  );

  if (updatedMap.size === 0) return { accounts, error: firstErr };
  return {
    accounts: accounts.map((a) => (updatedMap.has(a.id) ? { ...a, ...updatedMap.get(a.id) } : a)),
    error: firstErr,
  };
}

function defaultPermissionsFor(platform: Platform): string[] {
  if (platform === "youtube") return ["upload", "edit", "delete", "analytics"];
  if (platform === "instagram") return ["instagram_business_basic", "instagram_business_manage_insights", "instagram_business_content_publish"];
  return ["pages_read_engagement", "pages_manage_posts", "read_insights"];
}

function compactAccountForCookie(a: ConnectedAccount): ConnectedAccount {
  const safeAvatar =
    a.avatarUrl && a.avatarUrl.length <= 160
      ? a.avatarUrl
      : a.platform === "facebook" && a.externalId
        ? `https://graph.facebook.com/v21.0/${a.externalId}/picture?type=normal`
        : undefined;
  return {
    id: a.id,
    platform: a.platform,
    handle: (a.handle || "").slice(0, 48),
    displayName: (a.displayName || "").slice(0, 60),
    externalId: a.externalId,
    ...(safeAvatar ? { avatarUrl: safeAvatar } : {}),
    status: a.status,
    followers: Number(a.followers || 0),
    totalViews: Number(a.totalViews || 0),
    videoCount: Number(a.videoCount || 0),
    viewsLast48h: Number(a.viewsLast48h || 0),
    liveViewsPerMin: Number(a.liveViewsPerMin || 0),
    engagementRatePct: Number(a.engagementRatePct || 0),
    lastSyncedAt: a.lastSyncedAt,
  };
}

function readAccountsCookie(req: NextRequest, userId: string): ConnectedAccount[] {
  const raw = req.cookies.get(ACCOUNTS_COOKIE)?.value;
  const parsed = verifyToken<{ uid: string; items: ConnectedAccount[] }>(raw, getSecret());
  if (!parsed || parsed.uid !== userId || !Array.isArray(parsed.items)) return [];
  return parsed.items.map((a) => ({
    ...a,
    permissions: a.permissions && a.permissions.length > 0 ? a.permissions : defaultPermissionsFor(a.platform),
  }));
}

function writeAccountsCookie(
  res: NextResponse,
  userId: string,
  items: ConnectedAccount[],
  req: NextRequest
) {
  const compacted = items.slice(0, 12).map(compactAccountForCookie);
  let signed = signToken({ uid: userId, items: compacted }, getSecret());
  // Keep total cookie value safely below the browser's 4096-byte Set-Cookie limit
  if (signed.length > 3800) {
    const stripped = compacted.map(({ avatarUrl: _a, lastSyncedAt: _l, ...rest }) => ({
      ...rest,
      lastSyncedAt: "",
    }));
    signed = signToken({ uid: userId, items: stripped }, getSecret());
  }
  while (signed.length > 3800 && compacted.length > 1) {
    compacted.pop();
    const stripped = compacted.map(({ avatarUrl: _a, lastSyncedAt: _l, ...rest }) => ({
      ...rest,
      lastSyncedAt: "",
    }));
    signed = signToken({ uid: userId, items: stripped }, getSecret());
  }
  setHttpCookie(res, ACCOUNTS_COOKIE, signed, SESSION_TTL_SEC, req);
}

function readSchedulesCookie(req: NextRequest, userId: string): ScheduledPost[] {
  const raw = req.cookies.get(SCHEDULES_COOKIE)?.value;
  const parsed = verifyToken<{ uid: string; items: ScheduledPost[] }>(raw, getSecret());
  if (!parsed || parsed.uid !== userId || !Array.isArray(parsed.items)) return [];
  return parsed.items;
}

function writeSchedulesCookie(
  res: NextResponse,
  userId: string,
  items: ScheduledPost[],
  req: NextRequest
) {
  setHttpCookie(
    res,
    SCHEDULES_COOKIE,
    signToken({ uid: userId, items: items.slice(0, 12) }, getSecret()),
    SESSION_TTL_SEC,
    req
  );
}

function setHttpCookie(
  res: NextResponse,
  name: string,
  value: string,
  maxAgeSec: number,
  req: NextRequest
) {
  const isHttps = getOrigin(req).startsWith("https://");
  res.cookies.set({
    name,
    value,
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: maxAgeSec,
  });
}

async function fetchWithTimeout(url: string, init?: RequestInit, ms = 8000): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function getValidAccessToken(
  req: NextRequest
): Promise<{ token: string | null; refreshed?: OAuthTokens }> {
  const tokens = readTokenCookie(req);
  if (!tokens) return { token: null };

  if (tokens.accessToken && tokens.expiresAt > Date.now() + 60_000) {
    return { token: tokens.accessToken };
  }

  if (tokens.refreshToken && isGoogleConfigured()) {
    try {
      const res = await fetchWithTimeout("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: process.env.GOOGLE_CLIENT_ID || "",
          client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
          refresh_token: tokens.refreshToken,
          grant_type: "refresh_token",
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { access_token?: string; expires_in?: number };
        if (data.access_token) {
          const updated: OAuthTokens = {
            ...tokens,
            accessToken: data.access_token,
            expiresAt: Date.now() + (data.expires_in || 3600) * 1000,
          };
          return { token: data.access_token, refreshed: updated };
        }
      }
    } catch {
      return { token: null };
    }
  }
  return { token: tokens.accessToken || null };
}

function isoDateDaysAgo(daysAgo: number): string {
  const d = new Date(Date.now() - daysAgo * 86_400_000);
  return d.toISOString().slice(0, 10);
}

function parseIsoDuration(iso?: string): { seconds: number; label: string } {
  if (!iso) return { seconds: 0, label: "0:00" };
  const m = iso.match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return { seconds: 0, label: "0:00" };
  const d = Number(m[1] || 0);
  const h = d * 24 + Number(m[2] || 0);
  const min = Number(m[3] || 0);
  const s = Number(m[4] || 0);
  const seconds = h * 3600 + min * 60 + s;
  const pad = (n: number) => String(n).padStart(2, "0");
  const label = h > 0 ? `${h}:${pad(min)}:${pad(s)}` : `${min}:${pad(s)}`;
  return { seconds, label };
}

function getDateRangeBounds(range: string): { startDate: string; endDate: string } {
  const endDate = isoDateDaysAgo(0);
  switch (range) {
    case "7d":
      return { startDate: isoDateDaysAgo(7), endDate };
    case "90d":
      return { startDate: isoDateDaysAgo(90), endDate };
    case "365d":
      return { startDate: isoDateDaysAgo(365), endDate };
    case "lifetime":
      return { startDate: "2005-01-01", endDate };
    case "year_2026":
      return { startDate: "2026-01-01", endDate };
    case "year_2025":
      return { startDate: "2025-01-01", endDate: "2025-12-31" };
    case "month_2026_11":
      return { startDate: "2026-11-01", endDate: "2026-11-30" };
    case "month_2026_10":
      return { startDate: "2026-10-01", endDate: "2026-10-31" };
    case "month_2026_09":
      return { startDate: "2026-09-01", endDate: "2026-09-30" };
    case "28d":
    default:
      return { startDate: isoDateDaysAgo(28), endDate };
  }
}


// ─── Supabase PostgREST Live Snapshot Helpers (zero extra dependencies) ──────
function getSupabaseConfig(): { url: string; key: string } | null {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || "";
  if (!url || !key) return null;
  return { url, key };
}

async function sbFetch(path: string, init?: RequestInit): Promise<Response | null> {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;
  try {
    return await fetchWithTimeout(
      `${cfg.url}/rest/v1/${path}`,
      {
        ...init,
        headers: {
          apikey: cfg.key,
          Authorization: `Bearer ${cfg.key}`,
          "Content-Type": "application/json",
          ...(init?.headers || {}),
        },
      },
      5000
    );
  } catch {
    return null;
  }
}

async function upsertTrackedChannel(params: {
  channelId: string;
  userId: string;
  title: string;
  handle: string;
  avatarUrl?: string;
  refreshToken?: string;
}): Promise<void> {
  if (!getSupabaseConfig() || !params.refreshToken) return;
  await sbFetch("tracked_channels?on_conflict=channel_id", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify([
      {
        channel_id: params.channelId,
        user_id: params.userId,
        title: params.title,
        handle: params.handle,
        avatar_url: params.avatarUrl || null,
        refresh_token: params.refreshToken,
        updated_at: new Date().toISOString(),
      },
    ]),
  });
}

async function recordChannelSnapshot(acc: ConnectedAccount): Promise<boolean> {
  if (!getSupabaseConfig() || acc.platform !== "youtube" || !acc.externalId) return false;
  // Throttle to max 1 snapshot per 55s per channel
  const checkRes = await sbFetch(
    `channel_snapshots?channel_id=eq.${encodeURIComponent(acc.externalId)}&select=captured_at&order=captured_at.desc&limit=1`
  );
  if (checkRes?.ok) {
    const latest = (await checkRes.json().catch(() => [])) as Array<{ captured_at: string }>;
    if (latest[0]?.captured_at) {
      const ageMs = Date.now() - new Date(latest[0].captured_at).getTime();
      if (ageMs < 55_000) return false;
    }
  }
  const ins = await sbFetch("channel_snapshots", {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify([
      {
        channel_id: acc.externalId,
        views: acc.totalViews || 0,
        subscribers: acc.followers || 0,
        video_count: acc.videoCount || 0,
        captured_at: new Date().toISOString(),
      },
    ]),
  });
  // Occasionally prune snapshots older than 50 hours so free DB stays tiny
  if (Math.random() < 0.05) {
    const cutoff = new Date(Date.now() - 50 * 3600 * 1000).toISOString();
    await sbFetch(`channel_snapshots?captured_at=lt.${encodeURIComponent(cutoff)}`, {
      method: "DELETE",
    });
  }
  return Boolean(ins?.ok);
}

interface LiveTrackingStats {
  enabled: boolean;
  snapshotCount: number;
  trackingSince: string | null;
  viewsLast60m: number;
  viewsLast48hSnapshot: number;
  viewsPerMin: number;
  viewsPerSec: number;
  buckets60m: Array<{ label: string; youtube: number; instagram: number; facebook: number; total: number }>;
}

async function loadLiveSnapshotMetrics(channelIds: string[]): Promise<LiveTrackingStats> {
  const enabled = Boolean(getSupabaseConfig());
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
  if (!enabled || channelIds.length === 0) {
    return {
      enabled,
      snapshotCount: 0,
      trackingSince: null,
      viewsLast60m: 0,
      viewsLast48hSnapshot: 0,
      viewsPerMin: 0,
      viewsPerSec: 0,
      buckets60m: emptyBuckets,
    };
  }

  const since48h = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
  const inClause = channelIds.map((id) => `"${id.replace(/"/g, "")}"`).join(",");
  const res = await sbFetch(
    `channel_snapshots?channel_id=in.(${encodeURIComponent(inClause)})&captured_at=gte.${encodeURIComponent(since48h)}&select=channel_id,views,captured_at&order=captured_at.asc&limit=3000`
  );
  if (!res?.ok) {
    return {
      enabled,
      snapshotCount: 0,
      trackingSince: null,
      viewsLast60m: 0,
      viewsLast48hSnapshot: 0,
      viewsPerMin: 0,
      viewsPerSec: 0,
      buckets60m: emptyBuckets,
    };
  }

  const rows = (await res.json().catch(() => [])) as Array<{
    channel_id: string;
    views: number;
    captured_at: string;
  }>;
  if (rows.length === 0) {
    return {
      enabled,
      snapshotCount: 0,
      trackingSince: null,
      viewsLast60m: 0,
      viewsLast48hSnapshot: 0,
      viewsPerMin: 0,
      viewsPerSec: 0,
      buckets60m: emptyBuckets,
    };
  }

  // Group by channel to compute deltas accurately
  const byCh = new Map<string, Array<{ views: number; ts: number }>>();
  for (const r of rows) {
    const list = byCh.get(r.channel_id) || [];
    list.push({ views: Number(r.views || 0), ts: new Date(r.captured_at).getTime() });
    byCh.set(r.channel_id, list);
  }

  const now = Date.now();
  const oneHourAgo = now - 60 * 60 * 1000;
  let viewsLast48hSnapshot = 0;
  let viewsLast60m = 0;
  let rateViews = 0;
  let rateMinutes = 0;
  const bucketTotals = Array(12).fill(0) as number[];

  for (const pts of byCh.values()) {
    if (pts.length < 2) continue;
    const first = pts[0];
    const last = pts[pts.length - 1];
    viewsLast48hSnapshot += Math.max(0, last.views - first.views);

    // 60m delta + 5-min bucket deltas
    const recentPts = pts.filter((p) => p.ts >= oneHourAgo);
    if (recentPts.length >= 2) {
      viewsLast60m += Math.max(0, recentPts[recentPts.length - 1].views - recentPts[0].views);
    }
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const cur = pts[i];
      if (cur.ts < oneHourAgo) continue;
      const delta = Math.max(0, cur.views - prev.views);
      const minsAgo = (now - cur.ts) / 60_000;
      const idx = Math.min(11, Math.max(0, 11 - Math.floor(minsAgo / 5)));
      bucketTotals[idx] += delta;
    }

    // Velocity rate over last 15-60 mins (or full span if shorter)
    const refPt = recentPts.length >= 2 ? recentPts[0] : first;
    const elapsedMin = Math.max(1, (last.ts - refPt.ts) / 60_000);
    rateViews += Math.max(0, last.views - refPt.views);
    rateMinutes = Math.max(rateMinutes, elapsedMin);
  }

  const viewsPerMin = rateMinutes > 0 ? Number((rateViews / rateMinutes).toFixed(2)) : 0;
  const viewsPerSec = Number((viewsPerMin / 60).toFixed(4));
  const buckets60m = bucketTotals.map((yt, idx) => {
    const minsAgo = (11 - idx) * 5;
    return {
      label: minsAgo === 0 ? "Now" : `-${minsAgo}m`,
      youtube: yt,
      instagram: 0,
      facebook: 0,
      total: yt,
    };
  });

  return {
    enabled,
    snapshotCount: rows.length,
    trackingSince: rows[0]?.captured_at || null,
    viewsLast60m,
    viewsLast48hSnapshot,
    viewsPerMin,
    viewsPerSec,
    buckets60m,
  };
}

async function queryYouTubeAnalytics(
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

async function fetchRealYouTubeChannels(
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

function buildPulse(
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

  return {
    syncedAt: new Date(now).toISOString(),
    nextSyncAt: new Date(now + INTERVAL_SEC * 1000).toISOString(),
    intervalSec: INTERVAL_SEC,
    totalLiveViews48h,
    totalChannelViews,
    totalFollowers,
    deltaSinceLastSync: 0,
    byPlatform,
    buckets60m: liveTracking && liveTracking.snapshotCount >= 2 ? liveTracking.buckets60m : buckets60m,
    dailyVelocity,
    liveTracking: liveTracking || {
      enabled: Boolean(getSupabaseConfig()),
      snapshotCount: 0,
      trackingSince: null,
      viewsLast60m: 0,
      viewsLast48hSnapshot: 0,
      viewsPerMin: 0,
      viewsPerSec: 0,
      buckets60m,
    },
    liveSources: realSources.length > 0 ? realSources : liveSources,
    activeAccounts: accounts,
  };
}

const TRAFFIC_LABELS: Record<string, string> = {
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

const PALETTE = ["#7c6df6", "#38bdf8", "#f97316", "#fb7185", "#34d399", "#c4b5fd"];

async function handle(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path = [] } = await ctx.params;
  const route = `/${path.join("/")}`;
  const method = req.method.toUpperCase();

  if (method === "GET" && route === "/health") {
    const sbEnabled = Boolean(getSupabaseConfig());
    return NextResponse.json({
      status: "ok",
      service: "omnipulse-vercel-api",
      storageMode: sbEnabled ? "supabase+signed-cookie" : "signed-cookie",
      supabaseConnected: sbEnabled,
      syncIntervalSec: INTERVAL_SEC,
      googleConfigured: isGoogleConfigured(),
      metaConfigured: isMetaConfigured(),
      instagramConfigured: isInstagramConfigured(),
    });
  }

  if (method === "GET" && route === "/auth/me") {
    const user = readSession(req);
    return NextResponse.json(
      {
        authenticated: Boolean(user),
        user,
        googleConfigured: isGoogleConfigured(),
        metaConfigured: isMetaConfigured(),
        instagramConfigured: isInstagramConfigured(),
        redirectUri: getRedirectUri(req),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  if (method === "GET" && route === "/auth/google") {
    const origin = getOrigin(req);
    if (!isGoogleConfigured()) {
      return NextResponse.redirect(`${origin}/?auth=missing_google_config`);
    }
    const state = crypto.randomBytes(16).toString("hex");
    const params = new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID || "",
      redirect_uri: getRedirectUri(req),
      response_type: "code",
      scope: YOUTUBE_SCOPES,
      access_type: "offline",
      include_granted_scopes: "true",
      prompt: "consent select_account",
      state,
    });
    const res = NextResponse.redirect(
      `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
    );
    setHttpCookie(res, STATE_COOKIE, state, 600, req);
    return res;
  }

  if (method === "GET" && route === "/auth/google/callback") {
    const origin = getOrigin(req);
    if (!isGoogleConfigured()) {
      return NextResponse.redirect(`${origin}/?auth=missing_google_config`);
    }
    const code = req.nextUrl.searchParams.get("code") || "";
    const state = req.nextUrl.searchParams.get("state") || "";
    const savedState = req.cookies.get(STATE_COOKIE)?.value || "";

    const validState =
      state.length > 0 &&
      savedState.length === state.length &&
      crypto.timingSafeEqual(Buffer.from(state), Buffer.from(savedState));

    if (!code || !validState) {
      return NextResponse.redirect(`${origin}/?auth=invalid_state`);
    }

    try {
      const tokenRes = await fetchWithTimeout("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: process.env.GOOGLE_CLIENT_ID || "",
          client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
          redirect_uri: getRedirectUri(req),
          grant_type: "authorization_code",
        }),
      });
      if (!tokenRes.ok) {
        return NextResponse.redirect(`${origin}/?auth=token_exchange_failed`);
      }
      const tokenData = (await tokenRes.json()) as {
        access_token?: string;
        refresh_token?: string;
        expires_in?: number;
        scope?: string;
      };
      if (!tokenData.access_token) {
        return NextResponse.redirect(`${origin}/?auth=token_exchange_failed`);
      }

      const profileRes = await fetchWithTimeout(
        "https://www.googleapis.com/oauth2/v3/userinfo",
        { headers: { Authorization: `Bearer ${tokenData.access_token}` } }
      );
      if (!profileRes.ok) {
        return NextResponse.redirect(`${origin}/?auth=profile_fetch_failed`);
      }
      const profile = (await profileRes.json()) as {
        sub: string;
        name?: string;
        email?: string;
        picture?: string;
      };

      const prevTokens = readTokenCookie(req);
      const oauthTokens: OAuthTokens = {
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token || prevTokens?.refreshToken,
        expiresAt: Date.now() + (tokenData.expires_in || 3600) * 1000,
        scope: tokenData.scope || YOUTUBE_SCOPES,
      };

      const existingAccounts = readAccountsCookie(req, profile.sub);
      const ytResult = await fetchRealYouTubeChannels(tokenData.access_token, existingAccounts);
      await Promise.all(
        ytResult.accounts
          .filter((a) => a.platform === "youtube")
          .map(async (acc) => {
            await upsertTrackedChannel({
              channelId: acc.externalId,
              userId: profile.sub,
              title: acc.displayName,
              handle: acc.handle,
              avatarUrl: acc.avatarUrl,
              refreshToken: oauthTokens.refreshToken,
            });
            await recordChannelSnapshot(acc);
          })
      );

      const sessionUser: SessionUser = {
        id: profile.sub,
        name: profile.name || "Google Creator",
        email: profile.email || "",
        picture: profile.picture,
        provider: "google",
        scopes: oauthTokens.scope.split(" ").filter(Boolean),
        exp: Date.now() + SESSION_TTL_SEC * 1000,
      };

      const res = NextResponse.redirect(`${origin}/accounts?connected=youtube`);
      setHttpCookie(res, STATE_COOKIE, "", 0, req);
      setHttpCookie(res, SESSION_COOKIE, signToken(sessionUser, getSecret()), SESSION_TTL_SEC, req);
      setHttpCookie(res, TOKEN_COOKIE, signToken(oauthTokens, getSecret()), SESSION_TTL_SEC, req);
      writeAccountsCookie(res, profile.sub, ytResult.accounts, req);
      return res;
    } catch {
      return NextResponse.redirect(`${origin}/?auth=oauth_error`);
    }
  }

  if (method === "GET" && route === "/auth/meta") {
    const origin = getOrigin(req);
    const targetPlatform =
      req.nextUrl.searchParams.get("platform") === "facebook" ? "facebook" : "instagram";
    if (!isMetaConfigured()) {
      const msg = encodeURIComponent(
        "Meta API keys not configured yet. Add META_APP_ID and META_APP_SECRET in Vercel."
      );
      return NextResponse.redirect(`${origin}/accounts?error=${msg}`);
    }
    const nonce = crypto.randomBytes(16).toString("hex");
    const signedState = signToken({ nonce, platform: targetPlatform }, getSecret());
    const params =
      targetPlatform === "instagram"
        ? new URLSearchParams({
            client_id: process.env.META_APP_ID || "",
            config_id: getInstagramUnifiedConfigId(),
            redirect_uri: getMetaRedirectUri(req),
            response_type: "code",
            override_default_response_type: "true",
            prompt: "login",
            state: nonce,
          })
        : new URLSearchParams({
            client_id: process.env.META_APP_ID || "",
            redirect_uri: getMetaRedirectUri(req),
            response_type: "code",
            scope: META_FB_SCOPES,
            auth_type: "rerequest",
            state: nonce,
          });
    const res = NextResponse.redirect(
      `https://www.facebook.com/v21.0/dialog/oauth?${params.toString()}`
    );
    setHttpCookie(res, META_STATE_COOKIE, signedState, 600, req);
    return res;
  }

  if (method === "GET" && route === "/auth/meta/callback") {
    const origin = getOrigin(req);
    if (!isMetaConfigured()) {
      const msg = encodeURIComponent("Meta API keys are missing on server.");
      return NextResponse.redirect(`${origin}/accounts?error=${msg}`);
    }
    const errDesc = req.nextUrl.searchParams.get("error_description") || req.nextUrl.searchParams.get("error");
    if (errDesc) {
      return NextResponse.redirect(`${origin}/accounts?error=${encodeURIComponent(errDesc)}`);
    }
    const code = req.nextUrl.searchParams.get("code") || "";
    const state = req.nextUrl.searchParams.get("state") || "";
    const savedState = verifyToken<{ nonce: string; platform: "instagram" | "facebook" }>(
      req.cookies.get(META_STATE_COOKIE)?.value,
      getSecret()
    );
    if (!code || !savedState || savedState.nonce !== state) {
      return NextResponse.redirect(
        `${origin}/accounts?error=${encodeURIComponent("Invalid Meta OAuth state. Please try again.")}`
      );
    }

    try {
      const tokenParams = new URLSearchParams({
        client_id: process.env.META_APP_ID || "",
        client_secret: process.env.META_APP_SECRET || "",
        redirect_uri: getMetaRedirectUri(req),
        code,
      });
      const shortRes = await fetchWithTimeout(
        `https://graph.facebook.com/v21.0/oauth/access_token?${tokenParams.toString()}`
      );
      if (!shortRes.ok) {
        const errBody = (await shortRes.json().catch(() => ({}))) as { error?: { message?: string } };
        const detail = errBody?.error?.message || `HTTP ${shortRes.status}`;
        return NextResponse.redirect(
          `${origin}/accounts?error=${encodeURIComponent(`Meta token exchange failed: ${detail}`)}`
        );
      }
      const shortData = (await shortRes.json()) as { access_token?: string; expires_in?: number };
      if (!shortData.access_token) {
        return NextResponse.redirect(
          `${origin}/accounts?error=${encodeURIComponent("Meta did not return an access token.")}`
        );
      }

      let accessToken = shortData.access_token;
      let expiresIn = shortData.expires_in || 3600;
      const longParams = new URLSearchParams({
        grant_type: "fb_exchange_token",
        client_id: process.env.META_APP_ID || "",
        client_secret: process.env.META_APP_SECRET || "",
        fb_exchange_token: shortData.access_token,
      });
      const longRes = await fetchWithTimeout(
        `https://graph.facebook.com/v21.0/oauth/access_token?${longParams.toString()}`
      );
      if (longRes.ok) {
        const longData = (await longRes.json()) as { access_token?: string; expires_in?: number };
        if (longData.access_token) {
          accessToken = longData.access_token;
          expiresIn = longData.expires_in || 60 * 60 * 24 * 60;
        }
      }

      const meRes = await fetchWithTimeout(
        `https://graph.facebook.com/v21.0/me?fields=id,name,email,picture&access_token=${encodeURIComponent(accessToken)}`
      );
      const meData = meRes.ok
        ? ((await meRes.json()) as {
            id?: string;
            name?: string;
            email?: string;
            picture?: { data?: { url?: string } };
          })
        : {};

      const existingSession = readSession(req);
      const userId = existingSession?.id || `meta_${meData.id || crypto.randomBytes(6).toString("hex")}`;
      const mergedAccounts = [...readAccountsCookie(req, userId)];
      const nowIso = new Date().toISOString();
      let importedCount = 0;
      let unifiedIgErr = "";

      if (savedState.platform === "instagram") {
        const igFields = "id,username,name,profile_picture_url,followers_count,media_count";
        const assignedRes = await fetchWithTimeout(
          `https://graph.facebook.com/v21.0/me/assigned_instagram_accounts?fields=${encodeURIComponent(igFields)}&limit=50&access_token=${encodeURIComponent(accessToken)}`
        );
        if (assignedRes.ok) {
          const assignedJson = (await assignedRes.json().catch(() => ({ data: [] }))) as {
            data?: Array<{
              id: string;
              username?: string;
              name?: string;
              profile_picture_url?: string;
              followers_count?: number;
              media_count?: number;
            }>;
          };
          for (const rawIg of assignedJson.data || []) {
            if (!rawIg?.id) continue;
            let ig = rawIg;
            if (!ig.username) {
              const detRes = await fetchWithTimeout(
                `https://graph.facebook.com/v21.0/${encodeURIComponent(ig.id)}?fields=${encodeURIComponent(igFields)}&access_token=${encodeURIComponent(accessToken)}`
              );
              if (detRes.ok) {
                const det = (await detRes.json().catch(() => null)) as typeof rawIg | null;
                if (det?.id) ig = { ...ig, ...det };
              }
            }
            const igMetrics = await fetchInstagramAccountMetrics(ig.id, accessToken, 50);
            const igAcc: ConnectedAccount = {
              id: `acc_ig_${ig.id.slice(0, 10)}`,
              platform: "instagram",
              handle: ig.username ? `@${ig.username}` : ig.id,
              displayName: ig.name || ig.username || "Instagram Account",
              externalId: ig.id,
              avatarUrl: ig.profile_picture_url,
              status: "live",
              followers: Number(ig.followers_count ?? 0),
              totalViews: igMetrics.totalViews,
              videoCount: Number(ig.media_count ?? igMetrics.mediaCount ?? 0),
              viewsLast48h: igMetrics.viewsLast48h,
              liveViewsPerMin: 0,
              engagementRatePct: igMetrics.engagementRatePct,
              permissions: ["instagram_basic", "instagram_manage_insights", "instagram_content_publish"],
              lastSyncedAt: nowIso,
            };
            const idx = mergedAccounts.findIndex((a) => a.platform === "instagram" && a.externalId === ig.id);
            if (idx >= 0) mergedAccounts[idx] = { ...mergedAccounts[idx], ...igAcc };
            else mergedAccounts.unshift(igAcc);
            importedCount++;
          }
        } else {
          const eBody = (await assignedRes.json().catch(() => ({}))) as { error?: { message?: string } };
          unifiedIgErr = eBody?.error?.message || `HTTP ${assignedRes.status}`;
        }
      }

      const pageFields =
        savedState.platform === "facebook"
          ? "id,name,followers_count,fan_count,picture{url}"
          : "id,name,instagram_business_account{id,username,name,profile_picture_url,followers_count,media_count}";
      const pagesRes =
        importedCount === 0
          ? await fetchWithTimeout(
              `https://graph.facebook.com/v21.0/me/accounts?fields=${encodeURIComponent(pageFields)}&limit=50&access_token=${encodeURIComponent(accessToken)}`
            )
          : null;
      if (pagesRes && !pagesRes.ok && savedState.platform === "facebook") {
        const errBody = (await pagesRes.json().catch(() => ({}))) as { error?: { message?: string } };
        const detail = errBody?.error?.message || `HTTP ${pagesRes.status}`;
        return NextResponse.redirect(
          `${origin}/accounts?error=${encodeURIComponent(`Meta Pages API error: ${detail}`)}`
        );
      }
      type MetaPageItem = {
        id: string;
        name?: string;
        username?: string;
        fan_count?: number;
        followers_count?: number;
        picture?: { data?: { url?: string } };
        instagram_business_account?: {
          id: string;
          username?: string;
          name?: string;
          profile_picture_url?: string;
          followers_count?: number;
          media_count?: number;
        };
      };
      const pagesData =
        pagesRes && pagesRes.ok
          ? ((await pagesRes.json().catch(() => ({ data: [] }))) as { data?: MetaPageItem[] })
          : { data: [] };
      const pagesList: MetaPageItem[] = [...(pagesData.data || [])];
      let granularTargetIds: string[] = [];
      let directPageErr = unifiedIgErr;

      // Fallback for Facebook Login for Business / granular_scopes where /me/accounts returns []
      if (importedCount === 0 && pagesList.length === 0) {
        const appToken = `${process.env.META_APP_ID || ""}|${process.env.META_APP_SECRET || ""}`;
        const dbgRes = await fetchWithTimeout(
          `https://graph.facebook.com/v21.0/debug_token?input_token=${encodeURIComponent(accessToken)}&access_token=${encodeURIComponent(appToken)}`
        );
        if (dbgRes.ok) {
          const dbgJson = (await dbgRes.json().catch(() => ({}))) as {
            data?: {
              granular_scopes?: Array<{ scope?: string; target_ids?: string[] }>;
            };
          };
          const idSet = new Set<string>();
          for (const gs of dbgJson.data?.granular_scopes || []) {
            if (
              gs.scope &&
              (gs.scope.startsWith("pages_") || gs.scope === "read_insights" || gs.scope.startsWith("instagram_"))
            ) {
              for (const tid of gs.target_ids || []) {
                if (tid) idSet.add(tid);
              }
            }
          }
          granularTargetIds = Array.from(idSet);
          for (const pid of granularTargetIds.slice(0, 20)) {
            const pRes = await fetchWithTimeout(
              `https://graph.facebook.com/v21.0/${encodeURIComponent(pid)}?fields=${encodeURIComponent(pageFields)}&access_token=${encodeURIComponent(accessToken)}`
            );
            if (pRes.ok) {
              const pObj = (await pRes.json().catch(() => null)) as MetaPageItem | null;
              if (pObj?.id) pagesList.push(pObj);
            } else if (!directPageErr) {
              const eBody = (await pRes.json().catch(() => ({}))) as { error?: { message?: string } };
              directPageErr = eBody?.error?.message || `HTTP ${pRes.status}`;
            }
          }
        }
      }

      for (const page of pagesList) {
        if (savedState.platform === "facebook") {
          const fbAcc: ConnectedAccount = {
            id: `acc_fb_${page.id.slice(0, 10)}`,
            platform: "facebook",
            handle: page.username ? `@${page.username}` : page.name || page.id,
            displayName: page.name || "Facebook Page",
            externalId: page.id,
            avatarUrl: page.picture?.data?.url,
            status: "live",
            followers: Number(page.followers_count ?? page.fan_count ?? 0),
            totalViews: 0,
            videoCount: 0,
            viewsLast48h: 0,
            liveViewsPerMin: 0,
            engagementRatePct: 0,
            permissions: ["pages_read_engagement", "pages_manage_posts", "read_insights"],
            lastSyncedAt: nowIso,
          };
          const idx = mergedAccounts.findIndex((a) => a.platform === "facebook" && a.externalId === page.id);
          if (idx >= 0) mergedAccounts[idx] = { ...mergedAccounts[idx], ...fbAcc };
          else mergedAccounts.unshift(fbAcc);
          importedCount++;
        }

        const ig = page.instagram_business_account;
        if (savedState.platform === "instagram" && ig?.id) {
          const igMetrics = await fetchInstagramAccountMetrics(ig.id, accessToken, 50);
          const igAcc: ConnectedAccount = {
            id: `acc_ig_${ig.id.slice(0, 10)}`,
            platform: "instagram",
            handle: ig.username ? `@${ig.username}` : ig.id,
            displayName: ig.name || ig.username || "Instagram Account",
            externalId: ig.id,
            avatarUrl: ig.profile_picture_url,
            status: "live",
            followers: Number(ig.followers_count ?? 0),
            totalViews: igMetrics.totalViews,
            videoCount: Number(ig.media_count ?? igMetrics.mediaCount ?? 0),
            viewsLast48h: igMetrics.viewsLast48h,
            liveViewsPerMin: 0,
            engagementRatePct: igMetrics.engagementRatePct,
            permissions: ["instagram_basic", "instagram_manage_insights", "instagram_content_publish"],
            lastSyncedAt: nowIso,
          };
          const idx = mergedAccounts.findIndex((a) => a.platform === "instagram" && a.externalId === ig.id);
          if (idx >= 0) mergedAccounts[idx] = { ...mergedAccounts[idx], ...igAcc };
          else mergedAccounts.unshift(igAcc);
          importedCount++;
        }
      }

      if (importedCount === 0) {
        const permRes = await fetchWithTimeout(
          `https://graph.facebook.com/v21.0/me/permissions?access_token=${encodeURIComponent(accessToken)}`
        );
        const permJson = permRes.ok
          ? ((await permRes.json().catch(() => ({ data: [] }))) as {
              data?: Array<{ permission: string; status: string }>;
            })
          : { data: [] };
        const granted = (permJson.data || [])
          .filter((p) => p.status === "granted")
          .map((p) => p.permission);
        const diag = `Granted scopes: ${granted.length ? granted.join(", ") : "none"}${
          granularTargetIds.length ? ` · Selected IDs: ${granularTargetIds.length}` : ""
        }${directPageErr ? ` · Graph error: ${directPageErr}` : ""}`;
        const pageCount = pagesList.length;
        const hint =
          savedState.platform === "instagram"
            ? pageCount === 0
              ? `Meta returned 0 Facebook Pages. (${diag})`
              : `Found ${pageCount} Facebook Page(s) (${pagesList.map((p) => p.name || p.id).join(", ")}), but none has a linked Instagram Professional account.`
            : `Meta returned 0 Facebook Pages. (${diag})`;
        return NextResponse.redirect(`${origin}/accounts?error=${encodeURIComponent(hint)}`);
      }

      const res = NextResponse.redirect(`${origin}/accounts?connected=${savedState.platform}`);
      setHttpCookie(res, META_STATE_COOKIE, "", 0, req);
      setHttpCookie(
        res,
        META_TOKEN_COOKIE,
        signToken(
          {
            accessToken,
            expiresAt: Date.now() + expiresIn * 1000,
            scope: savedState.platform === "facebook" ? META_FB_SCOPES : META_IG_SCOPES,
          },
          getSecret()
        ),
        SESSION_TTL_SEC,
        req
      );
      if (!existingSession) {
        const metaSession: SessionUser = {
          id: userId,
          name: meData.name || "Meta Creator",
          email: meData.email || "",
          picture: meData.picture?.data?.url,
          provider: "meta",
          exp: Date.now() + SESSION_TTL_SEC * 1000,
        };
        setHttpCookie(res, SESSION_COOKIE, signToken(metaSession, getSecret()), SESSION_TTL_SEC, req);
      }
      writeAccountsCookie(res, userId, mergedAccounts, req);
      return res;
    } catch {
      return NextResponse.redirect(
        `${origin}/accounts?error=${encodeURIComponent("Meta OAuth failed. Please try again.")}`
      );
    }
  }

  if (method === "GET" && route === "/auth/instagram") {
    const origin = getOrigin(req);
    if (!isInstagramConfigured()) {
      const msg = encodeURIComponent(
        "Direct Instagram login is not configured yet. Add INSTAGRAM_APP_ID and INSTAGRAM_APP_SECRET in Vercel."
      );
      return NextResponse.redirect(`${origin}/accounts?error=${msg}`);
    }
    const nonce = crypto.randomBytes(16).toString("hex");
    const signedState = signToken({ nonce }, getSecret());
    const params = new URLSearchParams({
      client_id: process.env.INSTAGRAM_APP_ID || "",
      redirect_uri: getInstagramRedirectUri(req),
      response_type: "code",
      scope: IG_DIRECT_SCOPES,
      state: nonce,
    });
    const res = NextResponse.redirect(
      `https://www.instagram.com/oauth/authorize?${params.toString()}`
    );
    setHttpCookie(res, IG_STATE_COOKIE, signedState, 600, req);
    return res;
  }

  if (method === "GET" && route === "/auth/instagram/callback") {
    const origin = getOrigin(req);
    if (!isInstagramConfigured()) {
      const msg = encodeURIComponent("Instagram API keys are missing on server.");
      return NextResponse.redirect(`${origin}/accounts?error=${msg}`);
    }
    const errDesc =
      req.nextUrl.searchParams.get("error_description") ||
      req.nextUrl.searchParams.get("error_reason") ||
      req.nextUrl.searchParams.get("error");
    if (errDesc) {
      return NextResponse.redirect(`${origin}/accounts?error=${encodeURIComponent(errDesc)}`);
    }
    const rawCode = req.nextUrl.searchParams.get("code") || "";
    const code = rawCode.replace(/#_$/, "");
    const state = req.nextUrl.searchParams.get("state") || "";
    const savedState = verifyToken<{ nonce: string }>(
      req.cookies.get(IG_STATE_COOKIE)?.value,
      getSecret()
    );
    if (!code || !savedState || savedState.nonce !== state) {
      return NextResponse.redirect(
        `${origin}/accounts?error=${encodeURIComponent("Invalid Instagram OAuth state. Please try again.")}`
      );
    }

    try {
      const formBody = new URLSearchParams({
        client_id: process.env.INSTAGRAM_APP_ID || "",
        client_secret: process.env.INSTAGRAM_APP_SECRET || "",
        grant_type: "authorization_code",
        redirect_uri: getInstagramRedirectUri(req),
        code,
      });
      const shortRes = await fetchWithTimeout("https://api.instagram.com/oauth/access_token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: formBody.toString(),
      });
      if (!shortRes.ok) {
        const errBody = (await shortRes.json().catch(() => ({}))) as {
          error_message?: string;
          error?: { message?: string };
        };
        const detail = errBody?.error_message || errBody?.error?.message || `HTTP ${shortRes.status}`;
        return NextResponse.redirect(
          `${origin}/accounts?error=${encodeURIComponent(`Instagram token exchange failed: ${detail}`)}`
        );
      }
      const shortJson = (await shortRes.json().catch(() => ({}))) as {
        access_token?: string;
        user_id?: string | number;
        data?: Array<{ access_token?: string; user_id?: string | number }>;
      };
      const shortToken = shortJson.access_token || shortJson.data?.[0]?.access_token;
      const scopedUserId = String(shortJson.user_id || shortJson.data?.[0]?.user_id || "");
      if (!shortToken) {
        return NextResponse.redirect(
          `${origin}/accounts?error=${encodeURIComponent("Instagram did not return an access token.")}`
        );
      }

      let accessToken = shortToken;
      let expiresIn = 3600;
      const longParams = new URLSearchParams({
        grant_type: "ig_exchange_token",
        client_secret: process.env.INSTAGRAM_APP_SECRET || "",
        access_token: shortToken,
      });
      const longRes = await fetchWithTimeout(
        `https://graph.instagram.com/access_token?${longParams.toString()}`
      );
      if (longRes.ok) {
        const longData = (await longRes.json().catch(() => ({}))) as {
          access_token?: string;
          expires_in?: number;
        };
        if (longData.access_token) {
          accessToken = longData.access_token;
          expiresIn = longData.expires_in || 60 * 60 * 24 * 60;
        }
      }

      const igFields = "user_id,username,name,account_type,profile_picture_url,followers_count,follows_count,media_count";
      const meRes = await fetchWithTimeout(
        `https://graph.instagram.com/v21.0/me?fields=${encodeURIComponent(igFields)}&access_token=${encodeURIComponent(accessToken)}`
      );
      if (!meRes.ok) {
        const errBody = (await meRes.json().catch(() => ({}))) as { error?: { message?: string } };
        const detail = errBody?.error?.message || `HTTP ${meRes.status}`;
        return NextResponse.redirect(
          `${origin}/accounts?error=${encodeURIComponent(`Instagram profile error: ${detail}`)}`
        );
      }
      type IgProfile = {
        id?: string;
        user_id?: string;
        username?: string;
        name?: string;
        account_type?: string;
        profile_picture_url?: string;
        followers_count?: number;
        media_count?: number;
      };
      const meJson = (await meRes.json().catch(() => ({}))) as IgProfile & { data?: IgProfile[] };
      const ig = meJson.data?.[0] || meJson;
      const igId = String(ig.user_id || ig.id || scopedUserId);
      if (!igId) {
        return NextResponse.redirect(
          `${origin}/accounts?error=${encodeURIComponent("Instagram profile did not include an account ID.")}`
        );
      }

      const existingSession = readSession(req);
      const userId = existingSession?.id || `ig_${igId}`;
      const mergedAccounts = [...readAccountsCookie(req, userId)];
      const nowIso = new Date().toISOString();

      const igAcc: ConnectedAccount = {
        id: `acc_ig_${igId.slice(0, 10)}`,
        platform: "instagram",
        handle: ig.username ? `@${ig.username}` : igId,
        displayName: ig.name || ig.username || "Instagram Account",
        externalId: igId,
        avatarUrl: ig.profile_picture_url,
        status: "live",
        followers: Number(ig.followers_count ?? 0),
        totalViews: 0,
        videoCount: Number(ig.media_count ?? 0),
        viewsLast48h: 0,
        liveViewsPerMin: 0,
        engagementRatePct: 0,
        permissions: IG_DIRECT_SCOPES.split(","),
        lastSyncedAt: nowIso,
      };
      const idx = mergedAccounts.findIndex((a) => a.platform === "instagram" && a.externalId === igId);
      if (idx >= 0) mergedAccounts[idx] = { ...mergedAccounts[idx], ...igAcc };
      else mergedAccounts.unshift(igAcc);

      const res = NextResponse.redirect(`${origin}/accounts?connected=instagram`);
      setHttpCookie(res, IG_STATE_COOKIE, "", 0, req);
      setHttpCookie(
        res,
        IG_TOKEN_COOKIE,
        signToken(
          {
            accessToken,
            expiresAt: Date.now() + expiresIn * 1000,
            scope: IG_DIRECT_SCOPES,
          },
          getSecret()
        ),
        SESSION_TTL_SEC,
        req
      );
      if (!existingSession) {
        const igSession: SessionUser = {
          id: userId,
          name: ig.name || ig.username || "Instagram Creator",
          email: "",
          picture: ig.profile_picture_url,
          provider: "meta",
          exp: Date.now() + SESSION_TTL_SEC * 1000,
        };
        setHttpCookie(res, SESSION_COOKIE, signToken(igSession, getSecret()), SESSION_TTL_SEC, req);
      }
      writeAccountsCookie(res, userId, mergedAccounts, req);
      return res;
    } catch {
      return NextResponse.redirect(
        `${origin}/accounts?error=${encodeURIComponent("Instagram OAuth failed. Please try again.")}`
      );
    }
  }

  if (method === "POST" && route === "/auth/logout") {
    const res = NextResponse.json({ authenticated: false });
    setHttpCookie(res, SESSION_COOKIE, "", 0, req);
    setHttpCookie(res, TOKEN_COOKIE, "", 0, req);
    setHttpCookie(res, META_TOKEN_COOKIE, "", 0, req);
    setHttpCookie(res, IG_TOKEN_COOKIE, "", 0, req);
    return res;
  }

  const session = readSession(req);
  let accounts = session ? readAccountsCookie(req, session.id) : [];
  let schedules = session ? readSchedulesCookie(req, session.id) : [];

  // Real historical YouTube Insights (Data API v3 + Analytics API v2)
  if (method === "GET" && route === "/youtube/insights") {
    if (!session) {
      return NextResponse.json({
        connected: false,
        notice: "Sign in with Google to load your YouTube channel history.",
      });
    }
    const { token, refreshed } = await getValidAccessToken(req);
    if (!token) {
      return NextResponse.json({
        connected: false,
        notice: "Click Connect YouTube (Full Access) on the Accounts page to grant Analytics access.",
      });
    }

    const range = req.nextUrl.searchParams.get("range") || "28d";
    const { startDate, endDate } = getDateRangeBounds(range);

    // 1. Channel info + uploads playlist
    const chRes = await fetchWithTimeout(
      "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,contentDetails&mine=true",
      { headers: { Authorization: `Bearer ${token}` } },
      7000
    );
    if (!chRes.ok) {
      const errJson = (await chRes.json().catch(() => ({}))) as { error?: { message?: string } };
      return NextResponse.json({
        connected: false,
        notice: errJson?.error?.message || "Failed to load YouTube channel details.",
      });
    }
    const chJson = (await chRes.json()) as {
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
        statistics?: { subscriberCount?: string; viewCount?: string; videoCount?: string };
        contentDetails?: { relatedPlaylists?: { uploads?: string } };
      }>;
    };
    const ch = chJson.items?.[0];
    if (!ch) {
      return NextResponse.json({
        connected: false,
        notice: "No YouTube channel found on this Google account.",
      });
    }

    const uploadsId = ch.contentDetails?.relatedPlaylists?.uploads;

    // 2. Fetch real uploaded videos + Analytics API reports in parallel
    const [videosRaw, dailyRep, trafficRep, geoRep, deviceRep, perVideoRep, recent7dRep] = await Promise.all([
      (async () => {
        if (!uploadsId) return [];
        const plRes = await fetchWithTimeout(
          `https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&maxResults=50&playlistId=${encodeURIComponent(uploadsId)}`,
          { headers: { Authorization: `Bearer ${token}` } },
          7000
        );
        if (!plRes.ok) return [];
        const plData = (await plRes.json()) as {
          items?: Array<{ contentDetails?: { videoId?: string } }>;
        };
        const ids = (plData.items || [])
          .map((i) => i.contentDetails?.videoId)
          .filter((v): v is string => Boolean(v));
        if (ids.length === 0) return [];
        const vRes = await fetchWithTimeout(
          `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics,contentDetails&id=${encodeURIComponent(ids.join(","))}`,
          { headers: { Authorization: `Bearer ${token}` } },
          7000
        );
        if (!vRes.ok) return [];
        const vData = (await vRes.json()) as {
          items?: Array<{
            id: string;
            snippet?: {
              title?: string;
              publishedAt?: string;
              thumbnails?: {
                medium?: { url?: string };
                high?: { url?: string };
                default?: { url?: string };
              };
            };
            statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
            contentDetails?: { duration?: string };
          }>;
        };
        return (vData.items || []).map((v, i) => {
          const dur = parseIsoDuration(v.contentDetails?.duration);
          const views = Number(v.statistics?.viewCount || 0);
          const likes = Number(v.statistics?.likeCount || 0);
          const comments = Number(v.statistics?.commentCount || 0);
          const isShort = dur.seconds > 0 && dur.seconds <= 62;
          const thumbnailUrl =
            v.snippet?.thumbnails?.medium?.url ||
            v.snippet?.thumbnails?.high?.url ||
            v.snippet?.thumbnails?.default?.url ||
            `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`;
          return {
            id: v.id,
            title: v.snippet?.title || "Untitled video",
            format: (isShort ? "short" : "video") as "short" | "video",
            durationLabel: dur.label,
            publishedAt: v.snippet?.publishedAt
              ? new Date(v.snippet.publishedAt).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })
              : "—",
            views,
            engagedViews: views,
            watchHours: 0,
            subscribersDelta: 0,
            avgViewPct: 0,
            likes,
            comments,
            permalink: `https://www.youtube.com/watch?v=${v.id}`,
            platform: "youtube" as const,
            thumbnailUrl,
            thumbGradient: [PALETTE[i % PALETTE.length], "#0f172a"] as [string, string],
            live48hBars: Array(16).fill(0),
            live60mBars: Array(12).fill(0),
            live48hViews: views,
            live60mViews: 0,
          };
        });
      })(),
      queryYouTubeAnalytics(token, {
        startDate,
        endDate,
        dimensions: "day",
        metrics: "views,estimatedMinutesWatched,subscribersGained,subscribersLost,likes",
        sort: "day",
      }),
      queryYouTubeAnalytics(token, {
        startDate,
        endDate,
        dimensions: "insightTrafficSourceType",
        metrics: "views",
        sort: "-views",
      }),
      queryYouTubeAnalytics(token, {
        startDate,
        endDate,
        dimensions: "country",
        metrics: "views",
        sort: "-views",
        maxResults: "8",
      }),
      queryYouTubeAnalytics(token, {
        startDate,
        endDate,
        dimensions: "deviceType",
        metrics: "views",
        sort: "-views",
      }),
      queryYouTubeAnalytics(token, {
        startDate,
        endDate,
        dimensions: "video",
        metrics: "views,estimatedMinutesWatched,subscribersGained,averageViewPercentage",
        sort: "-views",
        maxResults: "50",
      }),
      queryYouTubeAnalytics(token, {
        startDate: isoDateDaysAgo(14),
        endDate: isoDateDaysAgo(0),
        dimensions: "day",
        metrics: "views",
        sort: "day",
      }),
    ]);

    const videoStatsMap = new Map<
      string,
      { views: number; watchHours: number; subscribersDelta: number; avgViewPct: number }
    >();
    for (const r of perVideoRep.rows) {
      const vid = String(r[0]);
      videoStatsMap.set(vid, {
        views: Number(r[1] || 0),
        watchHours: Number((Number(r[2] || 0) / 60).toFixed(1)),
        subscribersDelta: Number(r[3] || 0),
        avgViewPct: Number(Number(r[4] || 0).toFixed(1)),
      });
    }

    const videosList = videosRaw.map((v) => {
      const st = videoStatsMap.get(v.id);
      if (!st) return v;
      return {
        ...v,
        watchHours: st.watchHours,
        subscribersDelta: st.subscribersDelta,
        avgViewPct: st.avgViewPct,
      };
    });

    const dailySeries = dailyRep.rows.map((r) => {
      const dateStr = String(r[0]);
      const d = new Date(`${dateStr}T00:00:00Z`);
      return {
        date: dateStr,
        label: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        value: Number(r[1] || 0),
        watchHours: Number(r[2] || 0) / 60,
        subsNet: Number(r[3] || 0) - Number(r[4] || 0),
        likes: Number(r[5] || 0),
      };
    });

    const totalViewsRange = dailySeries.reduce((s, p) => s + p.value, 0);
    const totalWatchHoursRange = Number(
      dailySeries.reduce((s, p) => s + p.watchHours, 0).toFixed(1)
    );
    const totalSubsDelta = dailySeries.reduce((s, p) => s + p.subsNet, 0);
    const recent7dSeries = recent7dRep.rows.map((r, index) => {
      const dateStr = String(r[0]);
      const d = new Date(`${dateStr}T00:00:00Z`);
      return {
        index,
        rangeLabel: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        views: Number(r[1] || 0),
      };
    });
    const realtime48hTotal =
      recent7dSeries.length > 0
        ? recent7dSeries.slice(-2).reduce((s, p) => s + p.views, 0)
        : dailySeries.slice(-2).reduce((s, p) => s + p.value, 0);
    const realtime48hBars =
      recent7dSeries.length > 0
        ? recent7dSeries
        : dailySeries.slice(-14).map((p, index) => ({
            index,
            rangeLabel: p.label,
            views: p.value,
          }));

    const mapSegments = (rows: (string | number)[][], labelMap?: Record<string, string>) => {
      const sum = rows.reduce((acc, r) => acc + Number(r[1] || 0), 0);
      if (sum <= 0) return [];
      return rows.slice(0, 6).map((r, i) => {
        const key = String(r[0]);
        const value = Number(r[1] || 0);
        return {
          key,
          label: labelMap?.[key] || key,
          value,
          pct: Number(((value / sum) * 100).toFixed(1)),
          color: PALETTE[i % PALETTE.length],
        };
      });
    };

    const trafficSources = mapSegments(trafficRep.rows, TRAFFIC_LABELS);
    const geographies = mapSegments(geoRep.rows);
    const deviceTypes = mapSegments(deviceRep.rows);

    const res = NextResponse.json(
      {
        connected: true,
        notice: dailyRep.error
          ? `Channel & videos loaded, but YouTube Analytics API returned: ${dailyRep.error}`
          : undefined,
        channel: {
          name: ch.snippet?.title || "YouTube Channel",
          handle: ch.snippet?.customUrl || `@${(ch.snippet?.title || "channel").replace(/\s+/g, "")}`,
          avatarUrl:
            ch.snippet?.thumbnails?.medium?.url ||
            ch.snippet?.thumbnails?.high?.url ||
            ch.snippet?.thumbnails?.default?.url,
          totalSubscribers: Number(ch.statistics?.subscriberCount || 0),
          totalViews: Number(ch.statistics?.viewCount || 0),
          videoCount: Number(ch.statistics?.videoCount || 0),
        },
        totals: {
          views: totalViewsRange,
          watchTimeHours: totalWatchHoursRange,
          subscribersDelta: totalSubsDelta,
          realtime48hTotal,
        },
        dailySeries,
        realtime48hBars,
        videos: videosList,
        trafficSources,
        geographies,
        deviceTypes,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
    if (refreshed) {
      setHttpCookie(res, TOKEN_COOKIE, signToken(refreshed, getSecret()), SESSION_TTL_SEC, req);
    }
    return res;
  }

  // Single YouTube Video Insights (real per-video daily trend + traffic sources)
  if (method === "GET" && route === "/youtube/video-insights") {
    const videoId = req.nextUrl.searchParams.get("videoId") || "";
    if (!session || !videoId) {
      return NextResponse.json({ ok: false, error: "Missing session or videoId" }, { status: 400 });
    }
    const { token, refreshed } = await getValidAccessToken(req);
    if (!token) {
      return NextResponse.json({ ok: false, error: "YouTube token unavailable" }, { status: 401 });
    }
    const range = req.nextUrl.searchParams.get("range") || "28d";
    const { startDate, endDate } = getDateRangeBounds(range);
    const [dailyRep, trafficRep] = await Promise.all([
      queryYouTubeAnalytics(token, {
        startDate,
        endDate,
        dimensions: "day",
        metrics: "views,estimatedMinutesWatched,subscribersGained,averageViewPercentage,likes",
        filters: `video==${videoId}`,
        sort: "day",
      }),
      queryYouTubeAnalytics(token, {
        startDate,
        endDate,
        dimensions: "insightTrafficSourceType",
        metrics: "views",
        filters: `video==${videoId}`,
        sort: "-views",
      }),
    ]);
    const dailySeries = dailyRep.rows.map((r) => {
      const dateStr = String(r[0]);
      const d = new Date(`${dateStr}T00:00:00Z`);
      return {
        date: dateStr,
        label: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        value: Number(r[1] || 0),
        watchHours: Number((Number(r[2] || 0) / 60).toFixed(2)),
        subsNet: Number(r[3] || 0),
        avgViewPct: Number(Number(r[4] || 0).toFixed(1)),
        likes: Number(r[5] || 0),
      };
    });
    const tSum = trafficRep.rows.reduce((acc, r) => acc + Number(r[1] || 0), 0);
    const trafficSources =
      tSum > 0
        ? trafficRep.rows.slice(0, 6).map((r, i) => {
            const key = String(r[0]);
            const value = Number(r[1] || 0);
            return {
              key,
              label: TRAFFIC_LABELS[key] || key,
              value,
              pct: Number(((value / tSum) * 100).toFixed(1)),
              color: PALETTE[i % PALETTE.length],
            };
          })
        : [];
    const res = NextResponse.json(
      { ok: true, videoId, dailySeries, trafficSources, error: dailyRep.error },
      { headers: { "Cache-Control": "no-store" } }
    );
    if (refreshed) {
      setHttpCookie(res, TOKEN_COOKIE, signToken(refreshed, getSecret()), SESSION_TTL_SEC, req);
    }
    return res;
  }

  // Real Instagram & Facebook Insights (Meta Graph API v21.0)
  if (method === "GET" && route === "/meta/insights") {
    if (!session) {
      return NextResponse.json({
        connected: false,
        notice: "Sign in and connect an Instagram or Facebook account on the Accounts page.",
      });
    }
    const metaTok = readMetaTokenCookie(req);
    if (!metaTok?.accessToken) {
      return NextResponse.json({
        connected: false,
        notice: "Reconnect your Instagram or Facebook account on the Accounts page to refresh Meta insights.",
      });
    }
    const accountId = req.nextUrl.searchParams.get("accountId") || "";
    const range = req.nextUrl.searchParams.get("range") || "28d";
    const { startDate, endDate } = getDateRangeBounds(range);
    const targetAcc =
      accounts.find((a) => a.id === accountId && (a.platform === "instagram" || a.platform === "facebook")) ||
      accounts.find((a) => a.platform === "instagram" || a.platform === "facebook");
    if (!targetAcc) {
      return NextResponse.json({
        connected: false,
        notice: "No connected Instagram or Facebook account found. Add one on the Accounts page.",
      });
    }

    if (targetAcc.platform === "instagram") {
      const [profRes, metrics] = await Promise.all([
        fetchWithTimeout(
          `https://graph.facebook.com/v22.0/${encodeURIComponent(targetAcc.externalId)}?fields=id,username,name,profile_picture_url,followers_count,media_count&access_token=${encodeURIComponent(metaTok.accessToken)}`,
          undefined,
          7000
        ),
        fetchInstagramAccountMetrics(targetAcc.externalId, metaTok.accessToken, 50),
      ]);
      const prof = profRes.ok
        ? ((await profRes.json().catch(() => null)) as {
            username?: string;
            name?: string;
            profile_picture_url?: string;
            followers_count?: number;
            media_count?: number;
          } | null)
        : null;

      // Build daily series by publish date across media (real views per day)
      const dayBuckets = new Map<string, { views: number; likes: number; count: number }>();
      for (const m of metrics.media) {
        if (!m.timestampMs) continue;
        const iso = new Date(m.timestampMs).toISOString().slice(0, 10);
        if (iso < startDate || iso > endDate) continue;
        const cur = dayBuckets.get(iso) || { views: 0, likes: 0, count: 0 };
        cur.views += m.views;
        cur.likes += m.likes;
        cur.count += 1;
        dayBuckets.set(iso, cur);
      }
      const dailySeries = Array.from(dayBuckets.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([dateStr, agg]) => {
          const d = new Date(`${dateStr}T00:00:00Z`);
          return {
            date: dateStr,
            label: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
            value: agg.views,
            watchHours: 0,
            subsNet: 0,
            likes: agg.likes,
          };
        });

      const realtime48hBars = dailySeries.slice(-14).map((p, index) => ({
        index,
        rangeLabel: p.label,
        views: p.value,
      }));

      // Format breakdown as traffic/content distribution
      const reelsViews = metrics.media.filter((m) => m.format === "short").reduce((s, m) => s + m.views, 0);
      const postsViews = metrics.media.filter((m) => m.format !== "short").reduce((s, m) => s + m.views, 0);
      const fmtSum = reelsViews + postsViews;
      const trafficSources =
        fmtSum > 0
          ? [
              ...(reelsViews > 0
                ? [{ key: "REELS", label: "Instagram Reels", value: reelsViews, pct: Number(((reelsViews / fmtSum) * 100).toFixed(1)), color: PALETTE[0] }]
                : []),
              ...(postsViews > 0
                ? [{ key: "POSTS", label: "Feed Posts & Carousels", value: postsViews, pct: Number(((postsViews / fmtSum) * 100).toFixed(1)), color: PALETTE[1] }]
                : []),
            ]
          : [];

      return NextResponse.json(
        {
          connected: true,
          platform: "instagram",
          notice: metrics.error
            ? `Instagram Graph API note: ${metrics.error}`
            : metrics.totalViews === 0
              ? `Fetched ${metrics.mediaCount} Instagram media item(s) with 0 views. Make sure instagram_manage_insights is enabled in Meta Unified Login config (${getInstagramUnifiedConfigId()}) and reconnect Instagram.`
              : undefined,
          channel: {
            name: prof?.name || prof?.username || targetAcc.displayName,
            handle: prof?.username ? `@${prof.username}` : targetAcc.handle,
            avatarUrl: prof?.profile_picture_url || targetAcc.avatarUrl,
            totalSubscribers: Number(prof?.followers_count ?? targetAcc.followers ?? 0),
            totalViews: metrics.totalViews,
            videoCount: Number(prof?.media_count ?? metrics.mediaCount ?? 0),
          },
          totals: {
            views: metrics.totalViews,
            watchTimeHours: 0,
            subscribersDelta: 0,
            realtime48hTotal: metrics.viewsLast48h,
          },
          dailySeries,
          realtime48hBars,
          videos: metrics.media,
          trafficSources,
          geographies: [],
          deviceTypes: [],
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    // Facebook Page Insights
    const vidRes = await fetchWithTimeout(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(targetAcc.externalId)}/videos?fields=id,title,description,length,created_time,permalink_url,views,picture,likes.summary(true),comments.summary(true)&limit=50&access_token=${encodeURIComponent(metaTok.accessToken)}`,
      undefined,
      8000
    );
    const vidJson = vidRes.ok
      ? ((await vidRes.json().catch(() => ({ data: [] }))) as {
          data?: Array<{
            id: string;
            title?: string;
            description?: string;
            length?: number;
            created_time?: string;
            permalink_url?: string;
            views?: number;
            picture?: string;
            likes?: { summary?: { total_count?: number } };
            comments?: { summary?: { total_count?: number } };
          }>;
        })
      : { data: [] };
    const fbVideos = (vidJson.data || []).map((v, i) => {
      const secs = Math.round(Number(v.length || 0));
      const m = Math.floor(secs / 60);
      const s = secs % 60;
      const views = Number(v.views || 0);
      const likes = Number(v.likes?.summary?.total_count || 0);
      const comments = Number(v.comments?.summary?.total_count || 0);
      return {
        id: v.id,
        title: v.title || (v.description || "").slice(0, 80) || `Facebook Video ${i + 1}`,
        format: (secs > 0 && secs <= 62 ? "short" : "video") as "short" | "video",
        durationLabel: secs > 0 ? `${m}:${String(s).padStart(2, "0")}` : "Video",
        publishedAt: v.created_time
          ? new Date(v.created_time).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
          : "—",
        views,
        engagedViews: views,
        watchHours: 0,
        subscribersDelta: 0,
        avgViewPct: 0,
        likes,
        comments,
        permalink: v.permalink_url ? `https://www.facebook.com${v.permalink_url}` : undefined,
        platform: "facebook" as const,
        thumbnailUrl: v.picture,
        thumbGradient: [PALETTE[i % PALETTE.length], "#0f172a"] as [string, string],
        live48hBars: Array(16).fill(0),
        live60mBars: Array(12).fill(0),
        live48hViews: views,
        live60mViews: 0,
      };
    });
    const fbTotalViews = fbVideos.reduce((s, v) => s + v.views, 0);
    return NextResponse.json(
      {
        connected: true,
        platform: "facebook",
        notice: !vidRes.ok ? "Facebook Page video insights require Page access token permissions." : undefined,
        channel: {
          name: targetAcc.displayName,
          handle: targetAcc.handle,
          avatarUrl: targetAcc.avatarUrl,
          totalSubscribers: targetAcc.followers,
          totalViews: fbTotalViews,
          videoCount: fbVideos.length,
        },
        totals: {
          views: fbTotalViews,
          watchTimeHours: 0,
          subscribersDelta: 0,
          realtime48hTotal: 0,
        },
        dailySeries: [],
        realtime48hBars: [],
        videos: fbVideos,
        trafficSources: [],
        geographies: [],
        deviceTypes: [],
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  if (method === "GET" && route === "/cron/snapshot") {
    const secret = process.env.CRON_SECRET;
    if (secret) {
      const auth = req.headers.get("authorization") || "";
      const qsSecret = req.nextUrl.searchParams.get("secret") || "";
      if (auth !== `Bearer ${secret}` && qsSecret !== secret) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
    }
    if (!getSupabaseConfig()) {
      return NextResponse.json({ ok: false, error: "Supabase not configured" }, { status: 500 });
    }
    const chRes = await sbFetch("tracked_channels?select=channel_id,title,handle,avatar_url,refresh_token&limit=50");
    if (!chRes?.ok) {
      return NextResponse.json({ ok: false, error: "Failed to read tracked_channels" }, { status: 500 });
    }
    const tracked = (await chRes.json().catch(() => [])) as Array<{
      channel_id: string;
      title: string;
      handle: string | null;
      avatar_url: string | null;
      refresh_token: string;
    }>;
    let updated = 0;
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    if (clientId && clientSecret) {
      for (const row of tracked) {
        try {
          const tokRes = await fetchWithTimeout(
            "https://oauth2.googleapis.com/token",
            {
              method: "POST",
              headers: { "Content-Type": "application/x-www-form-urlencoded" },
              body: new URLSearchParams({
                client_id: clientId,
                client_secret: clientSecret,
                refresh_token: row.refresh_token,
                grant_type: "refresh_token",
              }).toString(),
            },
            6000
          );
          if (!tokRes.ok) continue;
          const tok = (await tokRes.json()) as { access_token?: string };
          if (!tok.access_token) continue;
          const ytRes = await fetchWithTimeout(
            `https://www.googleapis.com/youtube/v3/channels?part=statistics&id=${encodeURIComponent(row.channel_id)}`,
            { headers: { Authorization: `Bearer ${tok.access_token}` } },
            6000
          );
          if (!ytRes.ok) continue;
          const ytJson = (await ytRes.json()) as {
            items?: Array<{ statistics?: { viewCount?: string; subscriberCount?: string; videoCount?: string } }>;
          };
          const st = ytJson.items?.[0]?.statistics;
          if (!st) continue;
          const wrote = await recordChannelSnapshot({
            id: `cron_${row.channel_id}`,
            platform: "youtube",
            handle: row.handle || "",
            displayName: row.title,
            externalId: row.channel_id,
            status: "live",
            followers: Number(st.subscriberCount || 0),
            totalViews: Number(st.viewCount || 0),
            videoCount: Number(st.videoCount || 0),
            viewsLast48h: 0,
            liveViewsPerMin: 0,
            engagementRatePct: 0,
            lastSyncedAt: new Date().toISOString(),
          });
          if (wrote) updated += 1;
        } catch {
          // continue next channel
        }
      }
    }
    return NextResponse.json(
      { ok: true, tracked: tracked.length, updated, at: new Date().toISOString() },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  if ((method === "GET" && route === "/live/pulse") || (method === "POST" && route === "/live/sync")) {
    const accountId = req.nextUrl.searchParams.get("accountId") || "all";
    let youtubeSyncError: string | undefined;
    let refreshedTokens: OAuthTokens | undefined;
    let dailyVelocity: Array<{ label: string; youtube: number; instagram: number; facebook: number; total: number }> = [];
    let realSources: Array<{
      key: string;
      label: string;
      platform: Platform;
      views: number;
      liveDelta: number;
      sharePct: number;
      avgDurationSec: number;
      color: string;
    }> = [];

    if (session) {
      const { token, refreshed } = await getValidAccessToken(req);
      refreshedTokens = refreshed;
      if (token) {
        const [yt, velRep, srcRep] = await Promise.all([
          fetchRealYouTubeChannels(token, accounts),
          queryYouTubeAnalytics(token, {
            startDate: isoDateDaysAgo(14),
            endDate: isoDateDaysAgo(0),
            dimensions: "day",
            metrics: "views",
            sort: "day",
          }),
          queryYouTubeAnalytics(token, {
            startDate: isoDateDaysAgo(28),
            endDate: isoDateDaysAgo(0),
            dimensions: "insightTrafficSourceType",
            metrics: "views",
            sort: "-views",
          }),
        ]);
        accounts = yt.accounts;
        youtubeSyncError = yt.error || velRep.error;

        dailyVelocity = velRep.rows.map((r) => {
          const d = new Date(`${String(r[0])}T00:00:00Z`);
          const v = Number(r[1] || 0);
          return {
            label: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
            youtube: v,
            instagram: 0,
            facebook: 0,
            total: v,
          };
        });

        const srcSum = srcRep.rows.reduce((acc, r) => acc + Number(r[1] || 0), 0);
        if (srcSum > 0) {
          realSources = srcRep.rows.slice(0, 8).map((r, i) => {
            const key = String(r[0]);
            const views = Number(r[1] || 0);
            return {
              key,
              label: TRAFFIC_LABELS[key] || key,
              platform: "youtube" as Platform,
              views,
              liveDelta: 0,
              sharePct: Number(((views / srcSum) * 100).toFixed(1)),
              avgDurationSec: 0,
              color: PALETTE[i % PALETTE.length],
            };
          });
        }
      }
    }

    if (session) {
      const metaRef = await refreshMetaAccounts(req, accounts);
      accounts = metaRef.accounts;
      if (metaRef.error && !youtubeSyncError) youtubeSyncError = metaRef.error;
    }
    const ytAccounts = accounts.filter((a) => a.platform === "youtube");
    if (session && ytAccounts.length > 0) {
      const tokCookie = readTokenCookie(req);
      await Promise.all(
        ytAccounts.map(async (acc) => {
          if (tokCookie?.refreshToken) {
            await upsertTrackedChannel({
              channelId: acc.externalId,
              userId: session.id,
              title: acc.displayName,
              handle: acc.handle,
              avatarUrl: acc.avatarUrl,
              refreshToken: tokCookie.refreshToken,
            });
          }
          await recordChannelSnapshot(acc);
        })
      );
    }
    const targetIds =
      accountId && accountId !== "all"
        ? ytAccounts.filter((a) => a.id === accountId).map((a) => a.externalId)
        : ytAccounts.map((a) => a.externalId);
    const liveTracking = await loadLiveSnapshotMetrics(targetIds);
    // Attach real viewsPerMin from snapshots onto active YouTube accounts when available
    if (liveTracking.viewsPerMin > 0) {
      accounts = accounts.map((a) =>
        a.platform === "youtube" ? { ...a, liveViewsPerMin: liveTracking.viewsPerMin } : a
      );
    }

    const res = NextResponse.json(
      { ...buildPulse(accounts, accountId, dailyVelocity, realSources, liveTracking), youtubeSyncError },
      { headers: { "Cache-Control": "no-store" } }
    );
    if (session) writeAccountsCookie(res, session.id, accounts, req);
    if (refreshedTokens) {
      setHttpCookie(res, TOKEN_COOKIE, signToken(refreshedTokens, getSecret()), SESSION_TTL_SEC, req);
    }
    return res;
  }

  if (method === "GET" && route === "/accounts") {
    let youtubeSyncError: string | undefined;
    let refreshedTokens: OAuthTokens | undefined;
    if (session) {
      const { token, refreshed } = await getValidAccessToken(req);
      refreshedTokens = refreshed;
      if (token) {
        const yt = await fetchRealYouTubeChannels(token, accounts);
        accounts = yt.accounts;
        youtubeSyncError = yt.error;
      }
      const metaRef = await refreshMetaAccounts(req, accounts);
      accounts = metaRef.accounts;
      if (metaRef.error && !youtubeSyncError) youtubeSyncError = metaRef.error;
    }
    const res = NextResponse.json(
      { accounts, youtubeSyncError },
      { headers: { "Cache-Control": "no-store" } }
    );
    if (session) writeAccountsCookie(res, session.id, accounts, req);
    if (refreshedTokens) {
      setHttpCookie(res, TOKEN_COOKIE, signToken(refreshedTokens, getSecret()), SESSION_TTL_SEC, req);
    }
    return res;
  }

  if (method === "POST" && route === "/accounts") {
    if (!session) {
      return NextResponse.json({ error: "Please sign in with Google first" }, { status: 401 });
    }
    const body = (await req.json().catch(() => ({}))) as Partial<ConnectedAccount>;
    if (!body.platform || !body.handle || !body.displayName) {
      return NextResponse.json(
        { error: "platform, handle, and displayName are required" },
        { status: 400 }
      );
    }
    const created: ConnectedAccount = {
      id: `acc_${crypto.randomBytes(4).toString("hex")}`,
      platform: body.platform,
      handle: body.handle,
      displayName: body.displayName,
      externalId: body.externalId || `EXT_${Date.now()}`,
      status: "live",
      followers: Math.max(0, Number(body.followers) || 0),
      totalViews: Math.max(0, Number(body.totalViews) || 0),
      videoCount: Math.max(0, Number(body.videoCount) || 0),
      viewsLast48h: Math.max(0, Number(body.viewsLast48h) || 0),
      liveViewsPerMin: 0,
      engagementRatePct: 0,
      lastSyncedAt: new Date().toISOString(),
    };
    accounts = [...accounts, created];
    const res = NextResponse.json({ account: created }, { status: 201 });
    writeAccountsCookie(res, session.id, accounts, req);
    return res;
  }

  if (method === "PATCH" && route.startsWith("/accounts/")) {
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const id = route.slice("/accounts/".length);
    const acc = accounts.find((a) => a.id === id);
    if (!acc) return NextResponse.json({ error: "Account not found" }, { status: 404 });
    const body = (await req.json().catch(() => ({}))) as Partial<ConnectedAccount>;
    if (body.displayName) acc.displayName = body.displayName;
    if (body.handle) acc.handle = body.handle;
    if (body.externalId) acc.externalId = body.externalId;
    if (body.status === "paused" || body.status === "live") {
      acc.status = body.status;
    }
    const res = NextResponse.json({ account: acc });
    writeAccountsCookie(res, session.id, accounts, req);
    return res;
  }

  if (method === "DELETE" && route.startsWith("/accounts/")) {
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const id = route.slice("/accounts/".length);
    const nextAccounts = accounts.filter((a) => a.id !== id);
    if (nextAccounts.length === accounts.length) {
      return NextResponse.json({ error: "Account not found" }, { status: 404 });
    }
    const nextSchedules = schedules.map((s) => ({
      ...s,
      accountIds: s.accountIds.filter((aid) => aid !== id),
    }));
    const res = new NextResponse(null, { status: 204 });
    writeAccountsCookie(res, session.id, nextAccounts, req);
    writeSchedulesCookie(res, session.id, nextSchedules, req);
    return res;
  }

  // Real YouTube Channel Video Management (List, Edit, Delete)
  if (method === "GET" && route === "/youtube/videos") {
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { token } = await getValidAccessToken(req);
    if (!token) return NextResponse.json({ error: "YouTube OAuth token missing. Reconnect Google." }, { status: 401 });

    const chRes = await fetchWithTimeout(
      "https://www.googleapis.com/youtube/v3/channels?part=contentDetails&mine=true",
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!chRes.ok) {
      return NextResponse.json({ error: "Failed to read YouTube channel details" }, { status: chRes.status });
    }
    const chData = (await chRes.json()) as {
      items?: Array<{ contentDetails?: { relatedPlaylists?: { uploads?: string } } }>;
    };
    const uploadsId = chData.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
    if (!uploadsId) return NextResponse.json({ videos: [] });

    const plRes = await fetchWithTimeout(
      `https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&maxResults=25&playlistId=${encodeURIComponent(uploadsId)}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!plRes.ok) return NextResponse.json({ videos: [] });
    const plData = (await plRes.json()) as {
      items?: Array<{ contentDetails?: { videoId?: string } }>;
    };
    const ids = (plData.items || [])
      .map((i) => i.contentDetails?.videoId)
      .filter((v): v is string => Boolean(v));
    if (ids.length === 0) return NextResponse.json({ videos: [] });

    const vidRes = await fetchWithTimeout(
      `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics,status,contentDetails&id=${encodeURIComponent(ids.join(","))}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!vidRes.ok) return NextResponse.json({ videos: [] });
    const vidData = await vidRes.json();
    return NextResponse.json({ videos: vidData.items || [] });
  }

  if (method === "PATCH" && route.startsWith("/youtube/videos/")) {
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { token } = await getValidAccessToken(req);
    if (!token) return NextResponse.json({ error: "YouTube OAuth token missing. Reconnect Google." }, { status: 401 });
    const videoId = route.slice("/youtube/videos/".length);
    const body = (await req.json().catch(() => ({}))) as {
      title?: string;
      description?: string;
      tags?: string[];
      categoryId?: string;
      privacyStatus?: "public" | "private" | "unlisted";
    };

    const payload: Record<string, unknown> = { id: videoId };
    const parts: string[] = [];
    if (body.title !== undefined || body.description !== undefined || body.tags !== undefined) {
      parts.push("snippet");
      payload.snippet = {
        title: body.title,
        description: body.description ?? "",
        tags: body.tags,
        categoryId: body.categoryId || "22",
      };
    }
    if (body.privacyStatus) {
      parts.push("status");
      payload.status = { privacyStatus: body.privacyStatus };
    }
    if (parts.length === 0) {
      return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
    }

    const ytRes = await fetchWithTimeout(
      `https://www.googleapis.com/youtube/v3/videos?part=${parts.join(",")}`,
      {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      }
    );
    const data = await ytRes.json().catch(() => ({}));
    if (!ytRes.ok) {
      return NextResponse.json(
        { error: data?.error?.message || "Failed to update YouTube video" },
        { status: ytRes.status }
      );
    }
    return NextResponse.json({ video: data });
  }

  if (method === "DELETE" && route.startsWith("/youtube/videos/")) {
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { token } = await getValidAccessToken(req);
    if (!token) return NextResponse.json({ error: "YouTube OAuth token missing. Reconnect Google." }, { status: 401 });
    const videoId = route.slice("/youtube/videos/".length);

    const ytRes = await fetchWithTimeout(
      `https://www.googleapis.com/youtube/v3/videos?id=${encodeURIComponent(videoId)}`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    if (!ytRes.ok) {
      const data = await ytRes.json().catch(() => ({}));
      return NextResponse.json(
        { error: data?.error?.message || "Failed to delete YouTube video" },
        { status: ytRes.status }
      );
    }
    return new NextResponse(null, { status: 204 });
  }

  if (method === "GET" && route === "/schedules") {
    return NextResponse.json({ schedules }, { headers: { "Cache-Control": "no-store" } });
  }

  if (method === "POST" && route === "/schedules") {
    if (!session) {
      return NextResponse.json({ error: "Please sign in with Google first" }, { status: 401 });
    }
    const body = (await req.json().catch(() => ({}))) as Partial<ScheduledPost> & {
      scheduledFor?: string;
    };
    const scheduledAt = body.scheduledAt || body.scheduledFor;
    if (!body.title || !scheduledAt) {
      return NextResponse.json(
        { error: "title and scheduledAt are required" },
        { status: 400 }
      );
    }
    const accountIds = Array.isArray(body.accountIds) ? body.accountIds : [];
    const matched = accountIds
      .map((id) => accounts.find((a) => a.id === id))
      .filter((a): a is ConnectedAccount => Boolean(a));
    const platforms =
      matched.length > 0
        ? Array.from(new Set(matched.map((a) => a.platform)))
        : (["youtube"] as Platform[]);
    const created: ScheduledPost = {
      id: `sch_${crypto.randomBytes(4).toString("hex")}`,
      title: body.title,
      caption: body.caption || "",
      hashtags: body.hashtags || "",
      format: body.format || "short",
      mediaUrl: body.mediaUrl || "",
      accountIds: matched.length > 0 ? matched.map((a) => a.id) : accountIds,
      platforms,
      scheduledAt,
      timezone: body.timezone || "Asia/Kolkata",
      status: "scheduled",
      createdAt: new Date().toISOString(),
    };
    schedules = [created, ...schedules];
    const res = NextResponse.json({ schedule: created }, { status: 201 });
    writeSchedulesCookie(res, session.id, schedules, req);
    return res;
  }

  if (method === "POST" && route.startsWith("/schedules/") && route.endsWith("/publish")) {
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const id = route.slice("/schedules/".length, -"/publish".length);
    const sch = schedules.find((s) => s.id === id);
    if (!sch) return NextResponse.json({ error: "Scheduled item not found" }, { status: 404 });
    sch.status = "published";
    sch.publishedAt = new Date().toISOString();
    const res = NextResponse.json({ schedule: sch });
    writeSchedulesCookie(res, session.id, schedules, req);
    return res;
  }

  if (method === "PATCH" && route.startsWith("/schedules/")) {
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const id = route.slice("/schedules/".length);
    const sch = schedules.find((s) => s.id === id);
    if (!sch) return NextResponse.json({ error: "Scheduled item not found" }, { status: 404 });
    const body = (await req.json().catch(() => ({}))) as Partial<ScheduledPost>;
    if (body.title) sch.title = body.title;
    if (body.caption !== undefined) sch.caption = body.caption;
    if (body.hashtags !== undefined) sch.hashtags = body.hashtags;
    if (body.scheduledAt) sch.scheduledAt = body.scheduledAt;
    if (body.status) sch.status = body.status;
    const res = NextResponse.json({ schedule: sch });
    writeSchedulesCookie(res, session.id, schedules, req);
    return res;
  }

  if (method === "DELETE" && route.startsWith("/schedules/")) {
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const id = route.slice("/schedules/".length);
    const nextSchedules = schedules.filter((s) => s.id !== id);
    if (nextSchedules.length === schedules.length) {
      return NextResponse.json({ error: "Scheduled item not found" }, { status: 404 });
    }
    const res = new NextResponse(null, { status: 204 });
    writeSchedulesCookie(res, session.id, nextSchedules, req);
    return res;
  }

  return NextResponse.json({ error: `Route not found: ${method} /api${route}` }, { status: 404 });
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
