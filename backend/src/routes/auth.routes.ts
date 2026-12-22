import crypto from "node:crypto";
import { Router, type Request, type Response } from "express";
import type { AppEnv } from "../config/env.js";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  picture?: string;
  provider: "google";
  exp: number;
}

const SESSION_COOKIE = "omnipulse_session";
const STATE_COOKIE = "omnipulse_oauth_state";
const SESSION_TTL_SEC = 60 * 60 * 24 * 7;

const YOUTUBE_SCOPES = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/youtube",
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube.force-ssl",
  "https://www.googleapis.com/auth/yt-analytics.readonly",
].join(" ");

function parseCookies(header?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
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

function setCookie(res: Response, name: string, value: string, maxAgeSec: number, secure: boolean) {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    secure ? "SameSite=None" : "SameSite=Lax",
    `Max-Age=${maxAgeSec}`,
  ];
  if (secure) parts.push("Secure");
  res.append("Set-Cookie", parts.join("; "));
}

async function fetchWithTimeout(url: string, init?: RequestInit, ms = 8000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function createAuthRouter(env: AppEnv) {
  const router = Router();
  const secret = env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");
  const secureCookie = env.NODE_ENV === "production";
  const frontendUrl = env.FRONTEND_URL.replace(/\/$/, "");
  const redirectUri =
    env.GOOGLE_REDIRECT_URI || `http://localhost:${env.PORT}/api/auth/google/callback`;
  const googleConfigured = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

  const readSession = (req: Request): SessionUser | null => {
    const cookies = parseCookies(req.headers.cookie);
    const parsed = verifyToken<SessionUser>(cookies[SESSION_COOKIE], secret);
    if (!parsed || parsed.exp < Date.now()) return null;
    return parsed;
  };

  router.get("/me", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const user = readSession(req);
    res.json({
      authenticated: Boolean(user),
      user,
      googleConfigured,
      redirectUri,
    });
  });

  router.get("/google", (_req, res) => {
    if (!googleConfigured) {
      return res.redirect(`${frontendUrl}/?auth=missing_google_config`);
    }
    const state = crypto.randomBytes(16).toString("hex");
    setCookie(res, STATE_COOKIE, state, 600, secureCookie);

    const params = new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: YOUTUBE_SCOPES,
      access_type: "offline",
      include_granted_scopes: "true",
      prompt: "consent select_account",
      state,
    });
    return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  });

  router.get("/google/callback", async (req, res) => {
    if (!googleConfigured) {
      return res.redirect(`${frontendUrl}/?auth=missing_google_config`);
    }
    const code = typeof req.query.code === "string" ? req.query.code : "";
    const state = typeof req.query.state === "string" ? req.query.state : "";
    const cookies = parseCookies(req.headers.cookie);
    const savedState = cookies[STATE_COOKIE] || "";
    setCookie(res, STATE_COOKIE, "", 0, secureCookie);

    const validState =
      state.length > 0 &&
      savedState.length === state.length &&
      crypto.timingSafeEqual(Buffer.from(state), Buffer.from(savedState));

    if (!code || !validState) {
      return res.redirect(`${frontendUrl}/?auth=invalid_state`);
    }

    try {
      const tokenRes = await fetchWithTimeout("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: env.GOOGLE_CLIENT_ID,
          client_secret: env.GOOGLE_CLIENT_SECRET,
          redirect_uri: redirectUri,
          grant_type: "authorization_code",
        }),
      });
      if (!tokenRes.ok) {
        return res.redirect(`${frontendUrl}/?auth=token_exchange_failed`);
      }
      const tokenData = (await tokenRes.json()) as { access_token?: string };
      if (!tokenData.access_token) {
        return res.redirect(`${frontendUrl}/?auth=token_exchange_failed`);
      }

      const profileRes = await fetchWithTimeout("https://www.googleapis.com/oauth2/v3/userinfo", {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      if (!profileRes.ok) {
        return res.redirect(`${frontendUrl}/?auth=profile_fetch_failed`);
      }
      const profile = (await profileRes.json()) as {
        sub: string;
        name?: string;
        email?: string;
        picture?: string;
      };

      const sessionUser: SessionUser = {
        id: profile.sub,
        name: profile.name || "Google Creator",
        email: profile.email || "",
        picture: profile.picture,
        provider: "google",
        exp: Date.now() + SESSION_TTL_SEC * 1000,
      };
      setCookie(res, SESSION_COOKIE, signToken(sessionUser, secret), SESSION_TTL_SEC, secureCookie);
      return res.redirect(`${frontendUrl}/dashboard`);
    } catch {
      return res.redirect(`${frontendUrl}/?auth=oauth_error`);
    }
  });

  router.post("/logout", (_req, res) => {
    setCookie(res, SESSION_COOKIE, "", 0, secureCookie);
    res.json({ authenticated: false });
  });

  return router;
}
