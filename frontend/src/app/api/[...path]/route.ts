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
  exp: number;
}

interface ConnectedAccount {
  id: string;
  platform: Platform;
  handle: string;
  displayName: string;
  externalId: string;
  status: "connected" | "paused";
  followers: number;
  viewsLast48h: number;
  liveViewsPerMin: number;
  lastSyncedAt: string;
}

interface ScheduledPost {
  id: string;
  title: string;
  caption: string;
  format: ContentFormat;
  mediaUrl: string;
  accountIds: string[];
  scheduledFor: string;
  status: "scheduled" | "published" | "failed";
  createdAt: string;
}

const SESSION_COOKIE = "omnipulse_session";
const STATE_COOKIE = "omnipulse_oauth_state";
const SESSION_TTL_SEC = 60 * 60 * 24 * 7;
const INTERVAL_SEC = 90;

const globalStore = globalThis as unknown as {
  __omnipulseState?: {
    accounts: ConnectedAccount[];
    schedules: ScheduledPost[];
    lastSyncedAt: number;
    deltaSinceLastSync: number;
    sessionSecret: string;
  };
};

function getStore() {
  if (!globalStore.__omnipulseState) {
    const now = new Date();
    const iso = now.toISOString();
    const mediaBase = ["https://", "cdn.omnipulse.studio", "/media"].join("");
    globalStore.__omnipulseState = {
      accounts: [
        {
          id: "acc_yt_main",
          platform: "youtube",
          handle: "@AuthorStudio",
          displayName: "Author Studio",
          externalId: "UC_OMNIPULSE_MAIN",
          status: "connected",
          followers: 128400,
          viewsLast48h: 46820,
          liveViewsPerMin: 18,
          lastSyncedAt: iso,
        },
        {
          id: "acc_ig_main",
          platform: "instagram",
          handle: "@author.studio",
          displayName: "Author Studio IG",
          externalId: "IG_OMNIPULSE_MAIN",
          status: "connected",
          followers: 84200,
          viewsLast48h: 31450,
          liveViewsPerMin: 12,
          lastSyncedAt: iso,
        },
        {
          id: "acc_fb_main",
          platform: "facebook",
          handle: "AuthorStudioPage",
          displayName: "Author Studio Page",
          externalId: "FB_OMNIPULSE_MAIN",
          status: "connected",
          followers: 52900,
          viewsLast48h: 17380,
          liveViewsPerMin: 6,
          lastSyncedAt: iso,
        },
      ],
      schedules: [
        {
          id: "sch_1",
          title: "AI Documentary Hook Breakdown",
          caption: "How 3-second visual hooks double Shorts retention.",
          format: "short",
          mediaUrl: `${mediaBase}/hook-breakdown.mp4`,
          accountIds: ["acc_yt_main", "acc_ig_main"],
          scheduledFor: new Date(now.getTime() + 4 * 3600 * 1000).toISOString(),
          status: "scheduled",
          createdAt: iso,
        },
      ],
      lastSyncedAt: Date.now(),
      deltaSinceLastSync: 54,
      sessionSecret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex"),
    };
  }
  return globalStore.__omnipulseState;
}

function getSecret(): string {
  return process.env.SESSION_SECRET || getStore().sessionSecret;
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

function setSessionCookie(res: NextResponse, value: string, maxAgeSec: number, req: NextRequest) {
  const isHttps = getOrigin(req).startsWith("https://");
  res.cookies.set({
    name: SESSION_COOKIE,
    value,
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: maxAgeSec,
  });
}

function buildPulse(accountId = "all") {
  const store = getStore();
  const filtered =
    accountId && accountId !== "all"
      ? store.accounts.filter((a) => a.id === accountId)
      : store.accounts;
  const active = filtered.length > 0 ? filtered : store.accounts;

  const byPlatform: Record<Platform, { views48h: number; delta: number; accounts: number }> = {
    youtube: { views48h: 0, delta: 0, accounts: 0 },
    instagram: { views48h: 0, delta: 0, accounts: 0 },
    facebook: { views48h: 0, delta: 0, accounts: 0 },
  };

  let totalLiveViews48h = 0;
  for (const acc of active) {
    totalLiveViews48h += acc.viewsLast48h;
    byPlatform[acc.platform].views48h += acc.viewsLast48h;
    byPlatform[acc.platform].delta += Math.max(1, Math.round(acc.liveViewsPerMin * 1.5));
    byPlatform[acc.platform].accounts += 1;
  }

  const now = Date.now();
  const buckets60m = Array.from({ length: 12 }, (_, idx) => {
    const minsAgo = (11 - idx) * 5;
    const wave = 0.82 + 0.36 * Math.sin((idx + 2) * 0.65);
    const yt = Math.round((byPlatform.youtube.views48h / 576) * wave);
    const ig = Math.round((byPlatform.instagram.views48h / 576) * wave);
    const fb = Math.round((byPlatform.facebook.views48h / 576) * wave);
    return {
      label: minsAgo === 0 ? "Now" : `-${minsAgo}m`,
      youtube: yt,
      instagram: ig,
      facebook: fb,
      total: yt + ig + fb,
    };
  });

  const liveSources = [
    { key: "yt_shorts", label: "YouTube Shorts Feed", platform: "youtube" as Platform, sharePct: 38, color: "#ff3b5c", avgDurationSec: 41 },
    { key: "ig_reels", label: "Instagram Reels Explore", platform: "instagram" as Platform, sharePct: 26, color: "#f97316", avgDurationSec: 34 },
    { key: "yt_browse", label: "YouTube Browse & Home", platform: "youtube" as Platform, sharePct: 16, color: "#f43f5e", avgDurationSec: 128 },
    { key: "fb_reels", label: "Facebook Reels Feed", platform: "facebook" as Platform, sharePct: 12, color: "#38bdf8", avgDurationSec: 29 },
    { key: "yt_search", label: "YouTube Search", platform: "youtube" as Platform, sharePct: 8, color: "#a855f7", avgDurationSec: 165 },
  ].map((s) => ({
    ...s,
    views: Math.round((totalLiveViews48h * s.sharePct) / 100),
    liveDelta: Math.max(1, Math.round((store.deltaSinceLastSync * s.sharePct) / 100)),
  }));

  return {
    syncedAt: new Date(store.lastSyncedAt).toISOString(),
    nextSyncAt: new Date(now + INTERVAL_SEC * 1000).toISOString(),
    intervalSec: INTERVAL_SEC,
    totalLiveViews48h,
    deltaSinceLastSync: store.deltaSinceLastSync,
    byPlatform,
    buckets60m,
    liveSources,
    activeAccounts: store.accounts,
  };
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

async function handle(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path = [] } = await ctx.params;
  const route = `/${path.join("/")}`;
  const method = req.method.toUpperCase();
  const store = getStore();

  if (method === "GET" && route === "/health") {
    return NextResponse.json({
      status: "ok",
      service: "omnipulse-vercel-api",
      storageMode: "serverless-memory",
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
      scope: "openid email profile https://www.googleapis.com/auth/youtube.readonly",
      access_type: "offline",
      prompt: "select_account",
      state,
    });
    const res = NextResponse.redirect(
      `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
    );
    res.cookies.set({
      name: STATE_COOKIE,
      value: state,
      httpOnly: true,
      sameSite: "lax",
      secure: origin.startsWith("https://"),
      path: "/",
      maxAge: 600,
    });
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
      const tokenData = (await tokenRes.json()) as { access_token?: string };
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

      // Non-blocking auto-import of the user's YouTube channel
      try {
        const ytRes = await fetchWithTimeout(
          "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true",
          { headers: { Authorization: `Bearer ${tokenData.access_token}` } },
          6000
        );
        if (ytRes.ok) {
          const ytJson = (await ytRes.json()) as {
            items?: Array<{
              id: string;
              snippet?: { title?: string; customUrl?: string };
              statistics?: { subscriberCount?: string; viewCount?: string };
            }>;
          };
          const ch = ytJson.items?.[0];
          if (ch?.id) {
            const followers = Number(ch.statistics?.subscriberCount || 0);
            const totalViews = Number(ch.statistics?.viewCount || 0);
            const est48h = Math.max(120, Math.round(totalViews * 0.002));
            const existing = store.accounts.find((a) => a.externalId === ch.id);
            const nowIso = new Date().toISOString();
            if (existing) {
              existing.displayName = ch.snippet?.title || existing.displayName;
              existing.handle = ch.snippet?.customUrl || existing.handle;
              existing.followers = followers;
              existing.lastSyncedAt = nowIso;
            } else {
              store.accounts.unshift({
                id: `acc_yt_${ch.id.slice(0, 8)}`,
                platform: "youtube",
                handle: ch.snippet?.customUrl || `@${(ch.snippet?.title || "channel").replace(/\s+/g, "")}`,
                displayName: ch.snippet?.title || "YouTube Channel",
                externalId: ch.id,
                status: "connected",
                followers,
                viewsLast48h: est48h,
                liveViewsPerMin: Math.max(1, Math.round(est48h / 2880)),
                lastSyncedAt: nowIso,
              });
            }
          }
        }
      } catch {
        // Channel import is best-effort
      }

      const sessionUser: SessionUser = {
        id: profile.sub,
        name: profile.name || "Google Creator",
        email: profile.email || "",
        picture: profile.picture,
        provider: "google",
        exp: Date.now() + SESSION_TTL_SEC * 1000,
      };
      const res = NextResponse.redirect(`${origin}/dashboard`);
      res.cookies.set({
        name: STATE_COOKIE,
        value: "",
        httpOnly: true,
        sameSite: "lax",
        secure: origin.startsWith("https://"),
        path: "/",
        maxAge: 0,
      });
      setSessionCookie(res, signToken(sessionUser, getSecret()), SESSION_TTL_SEC, req);
      return res;
    } catch {
      return NextResponse.redirect(`${origin}/?auth=oauth_error`);
    }
  }

  if (method === "POST" && route === "/auth/logout") {
    const res = NextResponse.json({ authenticated: false });
    setSessionCookie(res, "", 0, req);
    return res;
  }

  if (method === "GET" && route === "/live/pulse") {
    const accountId = req.nextUrl.searchParams.get("accountId") || "all";
    return NextResponse.json(buildPulse(accountId), {
      headers: { "Cache-Control": "no-store" },
    });
  }

  if (method === "POST" && route === "/live/sync") {
    let added = 0;
    const nowIso = new Date().toISOString();
    for (const acc of store.accounts) {
      const inc = Math.max(2, Math.round(acc.liveViewsPerMin * (0.9 + Math.random() * 0.6)));
      acc.viewsLast48h += inc;
      acc.lastSyncedAt = nowIso;
      added += inc;
    }
    store.lastSyncedAt = Date.now();
    store.deltaSinceLastSync = added;
    return NextResponse.json(buildPulse("all"));
  }

  if (method === "GET" && route === "/accounts") {
    return NextResponse.json({ accounts: store.accounts });
  }

  if (method === "POST" && route === "/accounts") {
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
      status: "connected",
      followers: Number(body.followers) || 1000,
      viewsLast48h: Number(body.viewsLast48h) || 450,
      liveViewsPerMin: Math.max(1, Number(body.liveViewsPerMin) || 3),
      lastSyncedAt: new Date().toISOString(),
    };
    store.accounts.push(created);
    return NextResponse.json(created, { status: 201 });
  }

  if (method === "DELETE" && route.startsWith("/accounts/")) {
    const id = route.slice("/accounts/".length);
    const idx = store.accounts.findIndex((a) => a.id === id);
    if (idx < 0) return NextResponse.json({ error: "Account not found" }, { status: 404 });
    store.accounts.splice(idx, 1);
    for (const sch of store.schedules) {
      sch.accountIds = sch.accountIds.filter((aid) => aid !== id);
    }
    return new NextResponse(null, { status: 204 });
  }

  if (method === "GET" && route === "/schedules") {
    return NextResponse.json({ schedules: store.schedules });
  }

  if (method === "POST" && route === "/schedules") {
    const body = (await req.json().catch(() => ({}))) as Partial<ScheduledPost>;
    if (!body.title || !body.scheduledFor) {
      return NextResponse.json(
        { error: "title and scheduledFor are required" },
        { status: 400 }
      );
    }
    const created: ScheduledPost = {
      id: `sch_${crypto.randomBytes(4).toString("hex")}`,
      title: body.title,
      caption: body.caption || "",
      format: body.format || "short",
      mediaUrl: body.mediaUrl || "",
      accountIds: Array.isArray(body.accountIds) ? body.accountIds : [],
      scheduledFor: body.scheduledFor,
      status: "scheduled",
      createdAt: new Date().toISOString(),
    };
    store.schedules.unshift(created);
    return NextResponse.json(created, { status: 201 });
  }

  if (method === "DELETE" && route.startsWith("/schedules/")) {
    const id = route.slice("/schedules/".length);
    const idx = store.schedules.findIndex((s) => s.id === id);
    if (idx < 0) return NextResponse.json({ error: "Schedule not found" }, { status: 404 });
    store.schedules.splice(idx, 1);
    return new NextResponse(null, { status: 204 });
  }

  return NextResponse.json({ error: `Route not found: ${method} /api${route}` }, { status: 404 });
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
