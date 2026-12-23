import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import type { ConnectedAccount, MetaTokenPayload, OAuthTokens, Platform, ScheduledPost, SessionUser } from "./types";

export const SESSION_COOKIE = "omnipulse_session";
export const STATE_COOKIE = "omnipulse_oauth_state";
export const META_STATE_COOKIE = "omnipulse_meta_state";
export const IG_STATE_COOKIE = "omnipulse_ig_state";
export const TOKEN_COOKIE = "omnipulse_yt_token";
export const META_TOKEN_COOKIE = "omnipulse_meta_token";
export const IG_TOKEN_COOKIE = "omnipulse_ig_token";
export const ACCOUNTS_COOKIE = "omnipulse_accounts";
export const SCHEDULES_COOKIE = "omnipulse_schedules";
export const SESSION_TTL_SEC = 60 * 60 * 24 * 7;
export const INTERVAL_SEC = 60;

export const YOUTUBE_SCOPES = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/youtube",
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube.force-ssl",
  "https://www.googleapis.com/auth/yt-analytics.readonly",
].join(" ");

export const META_IG_SCOPES = [
  "instagram_basic",
  "instagram_manage_insights",
  "instagram_content_publish",
  "pages_show_list",
  "pages_read_engagement",
].join(",");

export const META_FB_SCOPES = [
  "pages_show_list",
  "pages_read_engagement",
  "pages_manage_posts",
  "read_insights",
].join(",");

export const IG_DIRECT_SCOPES = [
  "instagram_business_basic",
  "instagram_business_manage_insights",
  "instagram_business_content_publish",
].join(",");

export const fallbackSecret = crypto.randomBytes(32).toString("hex");

export function getSecret(): string {
  return process.env.SESSION_SECRET || fallbackSecret;
}

export function signToken(payload: object, secret: string): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifyToken<T>(token: string | undefined, secret: string): T | null {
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

export function getOrigin(req: NextRequest): string {
  const proto = req.headers.get("x-forwarded-proto") || "https";
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  if (host) return `${proto}://${host}`;
  return req.nextUrl.origin;
}

export function getRedirectUri(req: NextRequest): string {
  return process.env.GOOGLE_REDIRECT_URI || `${getOrigin(req)}/api/auth/google/callback`;
}

export function isGoogleConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function getMetaRedirectUri(req: NextRequest): string {
  return process.env.META_REDIRECT_URI || `${getOrigin(req)}/api/auth/meta/callback`;
}

export const DEFAULT_IG_UNIFIED_CONFIG_ID = "2202486907308054";

export function getInstagramUnifiedConfigId(): string {
  return process.env.META_IG_CONFIG_ID || DEFAULT_IG_UNIFIED_CONFIG_ID;
}

export function isMetaConfigured(): boolean {
  return Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET);
}

export function getInstagramRedirectUri(req: NextRequest): string {
  return process.env.INSTAGRAM_REDIRECT_URI || `${getOrigin(req)}/api/auth/instagram/callback`;
}

export function isInstagramConfigured(): boolean {
  return Boolean(process.env.INSTAGRAM_APP_ID && process.env.INSTAGRAM_APP_SECRET);
}

export function readSession(req: NextRequest): SessionUser | null {
  const raw = req.cookies.get(SESSION_COOKIE)?.value;
  const parsed = verifyToken<SessionUser>(raw, getSecret());
  if (!parsed || parsed.exp < Date.now()) return null;
  return parsed;
}

export function readTokenCookie(req: NextRequest): OAuthTokens | null {
  const raw = req.cookies.get(TOKEN_COOKIE)?.value;
  return verifyToken<OAuthTokens>(raw, getSecret());
}


export function readMetaTokenCookie(req: NextRequest): MetaTokenPayload | null {
  const raw = req.cookies.get(META_TOKEN_COOKIE)?.value;
  const parsed = verifyToken<MetaTokenPayload>(raw, getSecret());
  if (!parsed?.accessToken) return null;
  if (parsed.expiresAt && parsed.expiresAt < Date.now()) return null;
  return parsed;
}


export function defaultPermissionsFor(platform: Platform): string[] {
  if (platform === "youtube") return ["upload", "edit", "delete", "analytics"];
  if (platform === "instagram") return ["instagram_business_basic", "instagram_business_manage_insights", "instagram_business_content_publish"];
  return ["pages_read_engagement", "pages_manage_posts", "read_insights"];
}

export function compactAccountForCookie(a: ConnectedAccount): ConnectedAccount {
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

export function readAccountsCookie(req: NextRequest, userId: string): ConnectedAccount[] {
  const raw = req.cookies.get(ACCOUNTS_COOKIE)?.value;
  const parsed = verifyToken<{ uid: string; items: ConnectedAccount[] }>(raw, getSecret());
  if (!parsed || parsed.uid !== userId || !Array.isArray(parsed.items)) return [];
  return parsed.items.map((a) => ({
    ...a,
    permissions: a.permissions && a.permissions.length > 0 ? a.permissions : defaultPermissionsFor(a.platform),
  }));
}

export function writeAccountsCookie(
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

export function readSchedulesCookie(req: NextRequest, userId: string): ScheduledPost[] {
  const raw = req.cookies.get(SCHEDULES_COOKIE)?.value;
  const parsed = verifyToken<{ uid: string; items: ScheduledPost[] }>(raw, getSecret());
  if (!parsed || parsed.uid !== userId || !Array.isArray(parsed.items)) return [];
  return parsed.items;
}

export function writeSchedulesCookie(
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

export function setHttpCookie(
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

export async function fetchWithTimeout(url: string, init?: RequestInit, ms = 8000): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function getValidAccessToken(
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

export function isoDateDaysAgo(daysAgo: number): string {
  const d = new Date(Date.now() - daysAgo * 86_400_000);
  return d.toISOString().slice(0, 10);
}

export function parseIsoDuration(iso?: string): { seconds: number; label: string } {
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

export function getDateRangeBounds(range: string): { startDate: string; endDate: string } {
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
