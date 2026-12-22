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
  provider: "google";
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
const TOKEN_COOKIE = "omnipulse_yt_token";
const ACCOUNTS_COOKIE = "omnipulse_accounts";
const SCHEDULES_COOKIE = "omnipulse_schedules";
const SESSION_TTL_SEC = 60 * 60 * 24 * 7;
const INTERVAL_SEC = 90;

const YOUTUBE_SCOPES = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/youtube",
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube.force-ssl",
  "https://www.googleapis.com/auth/yt-analytics.readonly",
].join(" ");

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

function readAccountsCookie(req: NextRequest, userId: string): ConnectedAccount[] {
  const raw = req.cookies.get(ACCOUNTS_COOKIE)?.value;
  const parsed = verifyToken<{ uid: string; items: ConnectedAccount[] }>(raw, getSecret());
  if (!parsed || parsed.uid !== userId || !Array.isArray(parsed.items)) return [];
  return parsed.items;
}

function writeAccountsCookie(
  res: NextResponse,
  userId: string,
  items: ConnectedAccount[],
  req: NextRequest
) {
  setHttpCookie(
    res,
    ACCOUNTS_COOKIE,
    signToken({ uid: userId, items: items.slice(0, 12) }, getSecret()),
    SESSION_TTL_SEC,
    req
  );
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
        snippet?: { title?: string; customUrl?: string };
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

    const nowIso = new Date().toISOString();
    for (const ch of items) {
      if (!ch.id) continue;
      const followers = Number(ch.statistics?.subscriberCount || 0);
      const totalViews = Number(ch.statistics?.viewCount || 0);
      const videoCount = Number(ch.statistics?.videoCount || 0);
      const idx = accounts.findIndex((a) => a.externalId === ch.id);

      const updatedAcc: ConnectedAccount = {
        id: idx >= 0 ? accounts[idx].id : `acc_yt_${ch.id.slice(0, 10)}`,
        platform: "youtube",
        handle: ch.snippet?.customUrl || `@${(ch.snippet?.title || "channel").replace(/\s+/g, "")}`,
        displayName: ch.snippet?.title || "YouTube Channel",
        externalId: ch.id,
        status: idx >= 0 ? accounts[idx].status : "live",
        followers,
        totalViews,
        videoCount,
        viewsLast48h: 0,
        liveViewsPerMin: 0,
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

function buildPulse(accounts: ConnectedAccount[], accountId = "all") {
  const filtered =
    accountId && accountId !== "all"
      ? accounts.filter((a) => a.id === accountId)
      : accounts;
  const active = filtered.length > 0 ? filtered : accounts;

  const byPlatform: Record<Platform, { views48h: number; delta: number; accounts: number }> = {
    youtube: { views48h: 0, delta: 0, accounts: 0 },
    instagram: { views48h: 0, delta: 0, accounts: 0 },
    facebook: { views48h: 0, delta: 0, accounts: 0 },
  };

  let totalLiveViews48h = 0;
  for (const acc of active) {
    totalLiveViews48h += acc.viewsLast48h;
    byPlatform[acc.platform].views48h += acc.viewsLast48h;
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
    deltaSinceLastSync: 0,
    byPlatform,
    buckets60m,
    liveSources,
    activeAccounts: accounts,
  };
}

async function handle(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path = [] } = await ctx.params;
  const route = `/${path.join("/")}`;
  const method = req.method.toUpperCase();

  if (method === "GET" && route === "/health") {
    return NextResponse.json({
      status: "ok",
      service: "omnipulse-vercel-api",
      storageMode: "signed-cookie",
      syncIntervalSec: INTERVAL_SEC,
      googleConfigured: isGoogleConfigured(),
    });
  }

  if (method === "GET" && route === "/auth/me") {
    const user = readSession(req);
    return NextResponse.json(
      {
        authenticated: Boolean(user),
        user,
        googleConfigured: isGoogleConfigured(),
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

      const sessionUser: SessionUser = {
        id: profile.sub,
        name: profile.name || "Google Creator",
        email: profile.email || "",
        picture: profile.picture,
        provider: "google",
        scopes: oauthTokens.scope.split(" ").filter(Boolean),
        exp: Date.now() + SESSION_TTL_SEC * 1000,
      };

      const res = NextResponse.redirect(`${origin}/accounts`);
      setHttpCookie(res, STATE_COOKIE, "", 0, req);
      setHttpCookie(res, SESSION_COOKIE, signToken(sessionUser, getSecret()), SESSION_TTL_SEC, req);
      setHttpCookie(res, TOKEN_COOKIE, signToken(oauthTokens, getSecret()), SESSION_TTL_SEC, req);
      writeAccountsCookie(res, profile.sub, ytResult.accounts, req);
      return res;
    } catch {
      return NextResponse.redirect(`${origin}/?auth=oauth_error`);
    }
  }

  if (method === "POST" && route === "/auth/logout") {
    const res = NextResponse.json({ authenticated: false });
    setHttpCookie(res, SESSION_COOKIE, "", 0, req);
    setHttpCookie(res, TOKEN_COOKIE, "", 0, req);
    return res;
  }

  const session = readSession(req);
  let accounts = session ? readAccountsCookie(req, session.id) : [];
  let schedules = session ? readSchedulesCookie(req, session.id) : [];

  if (method === "GET" && route === "/live/pulse") {
    const accountId = req.nextUrl.searchParams.get("accountId") || "all";
    return NextResponse.json(buildPulse(accounts, accountId), {
      headers: { "Cache-Control": "no-store" },
    });
  }

  if (method === "POST" && route === "/live/sync") {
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
    }
    const res = NextResponse.json(
      { ...buildPulse(accounts, "all"), youtubeSyncError },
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
