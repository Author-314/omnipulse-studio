import crypto from "node:crypto";
import { observe } from "@/lib/server/telemetry";
import { takeRate } from "@/lib/server/access";
import { NextRequest, NextResponse } from "next/server";
import {
  IG_DIRECT_SCOPES,
  IG_STATE_COOKIE,
  IG_TOKEN_COOKIE,
  INTERVAL_SEC,
  META_FB_SCOPES,
  META_IG_SCOPES,
  META_STATE_COOKIE,
  META_TOKEN_COOKIE,
  SESSION_COOKIE,
  SESSION_TTL_SEC,
  STATE_COOKIE,
  TOKEN_COOKIE,
  YOUTUBE_SCOPES,
  fetchWithTimeout,
  getDateRangeBounds,
  getInstagramRedirectUri,
  getInstagramUnifiedConfigId,
  getMetaRedirectUri,
  getOrigin,
  getRedirectUri,
  getSecret,
  getValidAccessToken,
  isGoogleConfigured,
  isInstagramConfigured,
  isMetaConfigured,
  isoDateDaysAgo,
  parseIsoDuration,
  readAccountsCookie,
  readMetaTokenCookie,
  ACCOUNTS_COOKIE,
  SCHEDULES_COOKIE,
  readSession,
  readTokenCookie,
  setHttpCookie,
  signToken,
  verifyToken,
  writeAccountsCookie,
} from "@/lib/server/cookies";
import {
  fetchInstagramAccountMetrics,
  refreshMetaAccounts,
} from "@/lib/server/meta";
import {
  getSupabaseConfig,
  loadLiveSnapshotMetrics,
  recordChannelSnapshot,
  sbFetch,
  upsertTrackedChannel,
  upsertTrackedChannels,
  recordChannelSnapshots,
} from "@/lib/server/supabase";
import {
  PALETTE,
  TRAFFIC_LABELS,
  type ConnectedAccount,
  type OAuthTokens,
  type Platform,
  type ScheduledPost,
  type SessionUser,
} from "@/lib/server/types";
import {
  buildPulse,
  fetchRealYouTubeChannels,
  queryYouTubeAnalytics,
} from "@/lib/server/youtube";

import { queue, pauseJobs } from "@/lib/server/queue";
export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

async function dispatch(
  req: NextRequest,
  ctx: { params: Promise<{ path: string[] }> },
) {
  const { path = [] } = await ctx.params;
  const route = `/${path.join("/")}`;
  const method = req.method.toUpperCase();
  if (
    method !== "GET" &&
    req.headers.get("origin") &&
    req.headers.get("origin") !== req.nextUrl.origin &&
    req.headers.get("origin") !== getOrigin(req)
  )
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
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
      { headers: { "Cache-Control": "no-store" } },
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
      `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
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
      const tokenRes = await fetchWithTimeout(
        "https://oauth2.googleapis.com/token",
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            code,
            client_id: process.env.GOOGLE_CLIENT_ID || "",
            client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
            redirect_uri: getRedirectUri(req),
            grant_type: "authorization_code",
          }),
        },
      );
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
        { headers: { Authorization: `Bearer ${tokenData.access_token}` } },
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

      const prevTokens =
        readSession(req)?.id === profile.sub ? readTokenCookie(req) : null;
      const oauthTokens: OAuthTokens = {
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token || prevTokens?.refreshToken,
        expiresAt: Date.now() + (tokenData.expires_in || 3600) * 1000,
        scope: tokenData.scope || YOUTUBE_SCOPES,
      };

      const existingAccounts = readAccountsCookie(req, profile.sub);
      const ytResult = await fetchRealYouTubeChannels(
        tokenData.access_token,
        existingAccounts,
      );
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
          }),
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
      if (readSession(req)?.id !== profile.sub) {
        for (const key of [META_TOKEN_COOKIE, IG_TOKEN_COOKIE])
          setHttpCookie(res, key, "", 0, req);
      }
      setHttpCookie(res, STATE_COOKIE, "", 0, req);
      setHttpCookie(
        res,
        SESSION_COOKIE,
        signToken(sessionUser, getSecret()),
        SESSION_TTL_SEC,
        req,
      );
      setHttpCookie(
        res,
        TOKEN_COOKIE,
        signToken(oauthTokens, getSecret()),
        SESSION_TTL_SEC,
        req,
      );
      writeAccountsCookie(res, profile.sub, ytResult.accounts, req);
      return res;
    } catch {
      return NextResponse.redirect(`${origin}/?auth=oauth_error`);
    }
  }

  if (method === "GET" && route === "/auth/meta") {
    const origin = getOrigin(req);
    const targetPlatform =
      req.nextUrl.searchParams.get("platform") === "facebook"
        ? "facebook"
        : "instagram";
    if (!isMetaConfigured()) {
      const msg = encodeURIComponent(
        "Meta API keys not configured yet. Add META_APP_ID and META_APP_SECRET in Vercel.",
      );
      return NextResponse.redirect(`${origin}/accounts?error=${msg}`);
    }
    const nonce = crypto.randomBytes(16).toString("hex");
    const signedState = signToken(
      { nonce, platform: targetPlatform },
      getSecret(),
    );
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
      `https://www.facebook.com/v21.0/dialog/oauth?${params.toString()}`,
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
    const errDesc =
      req.nextUrl.searchParams.get("error_description") ||
      req.nextUrl.searchParams.get("error");
    if (errDesc) {
      return NextResponse.redirect(
        `${origin}/accounts?error=${encodeURIComponent(errDesc)}`,
      );
    }
    const code = req.nextUrl.searchParams.get("code") || "";
    const state = req.nextUrl.searchParams.get("state") || "";
    const savedState = verifyToken<{
      nonce: string;
      platform: "instagram" | "facebook";
    }>(req.cookies.get(META_STATE_COOKIE)?.value, getSecret());
    if (!code || !savedState || savedState.nonce !== state) {
      return NextResponse.redirect(
        `${origin}/accounts?error=${encodeURIComponent("Invalid Meta OAuth state. Please try again.")}`,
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
        `https://graph.facebook.com/v21.0/oauth/access_token?${tokenParams.toString()}`,
      );
      if (!shortRes.ok) {
        const errBody = (await shortRes.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        const detail = errBody?.error?.message || `HTTP ${shortRes.status}`;
        return NextResponse.redirect(
          `${origin}/accounts?error=${encodeURIComponent(`Meta token exchange failed: ${detail}`)}`,
        );
      }
      const shortData = (await shortRes.json()) as {
        access_token?: string;
        expires_in?: number;
      };
      if (!shortData.access_token) {
        return NextResponse.redirect(
          `${origin}/accounts?error=${encodeURIComponent("Meta did not return an access token.")}`,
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
        `https://graph.facebook.com/v21.0/oauth/access_token?${longParams.toString()}`,
      );
      if (longRes.ok) {
        const longData = (await longRes.json()) as {
          access_token?: string;
          expires_in?: number;
        };
        if (longData.access_token) {
          accessToken = longData.access_token;
          expiresIn = longData.expires_in || 60 * 60 * 24 * 60;
        }
      }

      const meRes = await fetchWithTimeout(
        `https://graph.facebook.com/v21.0/me?fields=id,name,email,picture&access_token=${encodeURIComponent(accessToken)}`,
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
      const userId =
        existingSession?.id ||
        `meta_${meData.id || crypto.randomBytes(6).toString("hex")}`;
      const mergedAccounts = [...readAccountsCookie(req, userId)];
      const nowIso = new Date().toISOString();
      let importedCount = 0;
      let unifiedIgErr = "";

      if (savedState.platform === "instagram") {
        const igFields =
          "id,username,name,profile_picture_url,followers_count,media_count";
        const assignedRes = await fetchWithTimeout(
          `https://graph.facebook.com/v21.0/me/assigned_instagram_accounts?fields=${encodeURIComponent(igFields)}&limit=50&access_token=${encodeURIComponent(accessToken)}`,
        );
        if (assignedRes.ok) {
          const assignedJson = (await assignedRes
            .json()
            .catch(() => ({ data: [] }))) as {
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
                `https://graph.facebook.com/v21.0/${encodeURIComponent(ig.id)}?fields=${encodeURIComponent(igFields)}&access_token=${encodeURIComponent(accessToken)}`,
              );
              if (detRes.ok) {
                const det = (await detRes.json().catch(() => null)) as
                  typeof rawIg | null;
                if (det?.id) ig = { ...ig, ...det };
              }
            }
            const igMetrics = await fetchInstagramAccountMetrics(
              ig.id,
              accessToken,
              50,
            );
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
              permissions: [
                "instagram_basic",
                "instagram_manage_insights",
                "instagram_content_publish",
              ],
              lastSyncedAt: nowIso,
            };
            const idx = mergedAccounts.findIndex(
              (a) => a.platform === "instagram" && a.externalId === ig.id,
            );
            if (idx >= 0)
              mergedAccounts[idx] = { ...mergedAccounts[idx], ...igAcc };
            else mergedAccounts.unshift(igAcc);
            importedCount++;
          }
        } else {
          const eBody = (await assignedRes.json().catch(() => ({}))) as {
            error?: { message?: string };
          };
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
              `https://graph.facebook.com/v21.0/me/accounts?fields=${encodeURIComponent(pageFields)}&limit=50&access_token=${encodeURIComponent(accessToken)}`,
            )
          : null;
      if (pagesRes && !pagesRes.ok && savedState.platform === "facebook") {
        const errBody = (await pagesRes.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        const detail = errBody?.error?.message || `HTTP ${pagesRes.status}`;
        return NextResponse.redirect(
          `${origin}/accounts?error=${encodeURIComponent(`Meta Pages API error: ${detail}`)}`,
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
          ? ((await pagesRes.json().catch(() => ({ data: [] }))) as {
              data?: MetaPageItem[];
            })
          : { data: [] };
      const pagesList: MetaPageItem[] = [...(pagesData.data || [])];
      let granularTargetIds: string[] = [];
      let directPageErr = unifiedIgErr;

      // Fallback for Facebook Login for Business / granular_scopes where /me/accounts returns []
      if (importedCount === 0 && pagesList.length === 0) {
        const appToken = `${process.env.META_APP_ID || ""}|${process.env.META_APP_SECRET || ""}`;
        const dbgRes = await fetchWithTimeout(
          `https://graph.facebook.com/v21.0/debug_token?input_token=${encodeURIComponent(accessToken)}&access_token=${encodeURIComponent(appToken)}`,
        );
        if (dbgRes.ok) {
          const dbgJson = (await dbgRes.json().catch(() => ({}))) as {
            data?: {
              granular_scopes?: Array<{
                scope?: string;
                target_ids?: string[];
              }>;
            };
          };
          const idSet = new Set<string>();
          for (const gs of dbgJson.data?.granular_scopes || []) {
            if (
              gs.scope &&
              (gs.scope.startsWith("pages_") ||
                gs.scope === "read_insights" ||
                gs.scope.startsWith("instagram_"))
            ) {
              for (const tid of gs.target_ids || []) {
                if (tid) idSet.add(tid);
              }
            }
          }
          granularTargetIds = Array.from(idSet);
          for (const pid of granularTargetIds.slice(0, 20)) {
            const pRes = await fetchWithTimeout(
              `https://graph.facebook.com/v21.0/${encodeURIComponent(pid)}?fields=${encodeURIComponent(pageFields)}&access_token=${encodeURIComponent(accessToken)}`,
            );
            if (pRes.ok) {
              const pObj = (await pRes
                .json()
                .catch(() => null)) as MetaPageItem | null;
              if (pObj?.id) pagesList.push(pObj);
            } else if (!directPageErr) {
              const eBody = (await pRes.json().catch(() => ({}))) as {
                error?: { message?: string };
              };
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
            permissions: [
              "pages_read_engagement",
              "pages_manage_posts",
              "read_insights",
            ],
            lastSyncedAt: nowIso,
          };
          const idx = mergedAccounts.findIndex(
            (a) => a.platform === "facebook" && a.externalId === page.id,
          );
          if (idx >= 0)
            mergedAccounts[idx] = { ...mergedAccounts[idx], ...fbAcc };
          else mergedAccounts.unshift(fbAcc);
          importedCount++;
        }

        const ig = page.instagram_business_account;
        if (savedState.platform === "instagram" && ig?.id) {
          const igMetrics = await fetchInstagramAccountMetrics(
            ig.id,
            accessToken,
            50,
          );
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
            permissions: [
              "instagram_basic",
              "instagram_manage_insights",
              "instagram_content_publish",
            ],
            lastSyncedAt: nowIso,
          };
          const idx = mergedAccounts.findIndex(
            (a) => a.platform === "instagram" && a.externalId === ig.id,
          );
          if (idx >= 0)
            mergedAccounts[idx] = { ...mergedAccounts[idx], ...igAcc };
          else mergedAccounts.unshift(igAcc);
          importedCount++;
        }
      }

      if (importedCount === 0) {
        const permRes = await fetchWithTimeout(
          `https://graph.facebook.com/v21.0/me/permissions?access_token=${encodeURIComponent(accessToken)}`,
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
          granularTargetIds.length
            ? ` · Selected IDs: ${granularTargetIds.length}`
            : ""
        }${directPageErr ? ` · Graph error: ${directPageErr}` : ""}`;
        const pageCount = pagesList.length;
        const hint =
          savedState.platform === "instagram"
            ? pageCount === 0
              ? `Meta returned 0 Facebook Pages. (${diag})`
              : `Found ${pageCount} Facebook Page(s) (${pagesList.map((p) => p.name || p.id).join(", ")}), but none has a linked Instagram Professional account.`
            : `Meta returned 0 Facebook Pages. (${diag})`;
        return NextResponse.redirect(
          `${origin}/accounts?error=${encodeURIComponent(hint)}`,
        );
      }

      const res = NextResponse.redirect(
        `${origin}/accounts?connected=${savedState.platform}`,
      );
      setHttpCookie(res, META_STATE_COOKIE, "", 0, req);
      setHttpCookie(
        res,
        META_TOKEN_COOKIE,
        signToken(
          {
            accessToken,
            expiresAt: Date.now() + expiresIn * 1000,
            scope:
              savedState.platform === "facebook"
                ? META_FB_SCOPES
                : META_IG_SCOPES,
          },
          getSecret(),
        ),
        SESSION_TTL_SEC,
        req,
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
        setHttpCookie(
          res,
          SESSION_COOKIE,
          signToken(metaSession, getSecret()),
          SESSION_TTL_SEC,
          req,
        );
      }
      writeAccountsCookie(res, userId, mergedAccounts, req);
      return res;
    } catch {
      return NextResponse.redirect(
        `${origin}/accounts?error=${encodeURIComponent("Meta OAuth failed. Please try again.")}`,
      );
    }
  }

  if (method === "GET" && route === "/auth/instagram") {
    const origin = getOrigin(req);
    if (!isInstagramConfigured()) {
      const msg = encodeURIComponent(
        "Direct Instagram login is not configured yet. Add INSTAGRAM_APP_ID and INSTAGRAM_APP_SECRET in Vercel.",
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
      `https://www.instagram.com/oauth/authorize?${params.toString()}`,
    );
    setHttpCookie(res, IG_STATE_COOKIE, signedState, 600, req);
    return res;
  }

  if (method === "GET" && route === "/auth/instagram/callback") {
    const origin = getOrigin(req);
    if (!isInstagramConfigured()) {
      const msg = encodeURIComponent(
        "Instagram API keys are missing on server.",
      );
      return NextResponse.redirect(`${origin}/accounts?error=${msg}`);
    }
    const errDesc =
      req.nextUrl.searchParams.get("error_description") ||
      req.nextUrl.searchParams.get("error_reason") ||
      req.nextUrl.searchParams.get("error");
    if (errDesc) {
      return NextResponse.redirect(
        `${origin}/accounts?error=${encodeURIComponent(errDesc)}`,
      );
    }
    const rawCode = req.nextUrl.searchParams.get("code") || "";
    const code = rawCode.replace(/#_$/, "");
    const state = req.nextUrl.searchParams.get("state") || "";
    const savedState = verifyToken<{ nonce: string }>(
      req.cookies.get(IG_STATE_COOKIE)?.value,
      getSecret(),
    );
    if (!code || !savedState || savedState.nonce !== state) {
      return NextResponse.redirect(
        `${origin}/accounts?error=${encodeURIComponent("Invalid Instagram OAuth state. Please try again.")}`,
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
      const shortRes = await fetchWithTimeout(
        "https://api.instagram.com/oauth/access_token",
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: formBody.toString(),
        },
      );
      if (!shortRes.ok) {
        const errBody = (await shortRes.json().catch(() => ({}))) as {
          error_message?: string;
          error?: { message?: string };
        };
        const detail =
          errBody?.error_message ||
          errBody?.error?.message ||
          `HTTP ${shortRes.status}`;
        return NextResponse.redirect(
          `${origin}/accounts?error=${encodeURIComponent(`Instagram token exchange failed: ${detail}`)}`,
        );
      }
      const shortJson = (await shortRes.json().catch(() => ({}))) as {
        access_token?: string;
        user_id?: string | number;
        data?: Array<{ access_token?: string; user_id?: string | number }>;
      };
      const shortToken =
        shortJson.access_token || shortJson.data?.[0]?.access_token;
      const scopedUserId = String(
        shortJson.user_id || shortJson.data?.[0]?.user_id || "",
      );
      if (!shortToken) {
        return NextResponse.redirect(
          `${origin}/accounts?error=${encodeURIComponent("Instagram did not return an access token.")}`,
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
        `https://graph.instagram.com/access_token?${longParams.toString()}`,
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

      const igFields =
        "user_id,username,name,account_type,profile_picture_url,followers_count,follows_count,media_count";
      const meRes = await fetchWithTimeout(
        `https://graph.instagram.com/v21.0/me?fields=${encodeURIComponent(igFields)}&access_token=${encodeURIComponent(accessToken)}`,
      );
      if (!meRes.ok) {
        const errBody = (await meRes.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        const detail = errBody?.error?.message || `HTTP ${meRes.status}`;
        return NextResponse.redirect(
          `${origin}/accounts?error=${encodeURIComponent(`Instagram profile error: ${detail}`)}`,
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
      const meJson = (await meRes.json().catch(() => ({}))) as IgProfile & {
        data?: IgProfile[];
      };
      const ig = meJson.data?.[0] || meJson;
      const igId = String(ig.user_id || ig.id || scopedUserId);
      if (!igId) {
        return NextResponse.redirect(
          `${origin}/accounts?error=${encodeURIComponent("Instagram profile did not include an account ID.")}`,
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
      const idx = mergedAccounts.findIndex(
        (a) => a.platform === "instagram" && a.externalId === igId,
      );
      if (idx >= 0) mergedAccounts[idx] = { ...mergedAccounts[idx], ...igAcc };
      else mergedAccounts.unshift(igAcc);

      const res = NextResponse.redirect(
        `${origin}/accounts?connected=instagram`,
      );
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
          getSecret(),
        ),
        SESSION_TTL_SEC,
        req,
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
        setHttpCookie(
          res,
          SESSION_COOKIE,
          signToken(igSession, getSecret()),
          SESSION_TTL_SEC,
          req,
        );
      }
      writeAccountsCookie(res, userId, mergedAccounts, req);
      return res;
    } catch {
      return NextResponse.redirect(
        `${origin}/accounts?error=${encodeURIComponent("Instagram OAuth failed. Please try again.")}`,
      );
    }
  }

  if (method === "POST" && route === "/auth/logout") {
    const res = NextResponse.json({ authenticated: false });
    setHttpCookie(res, SESSION_COOKIE, "", 0, req);
    setHttpCookie(res, TOKEN_COOKIE, "", 0, req);
    setHttpCookie(res, META_TOKEN_COOKIE, "", 0, req);
    setHttpCookie(res, IG_TOKEN_COOKIE, "", 0, req);
    for (const key of [
      ACCOUNTS_COOKIE,
      SCHEDULES_COOKIE,
      STATE_COOKIE,
      IG_STATE_COOKIE,
      META_STATE_COOKIE,
    ])
      setHttpCookie(res, key, "", 0, req);
    return res;
  }

  const session = readSession(req);
  let accounts = session ? readAccountsCookie(req, session.id) : [];
  if (
    route === "/tickets" ||
    route.startsWith("/support/tickets") ||
    route === "/media" ||
    route === "/cron/publish" ||
    route === "/schedules" ||
    route.startsWith("/schedules/")
  )
    return queue(req, route, session, accounts);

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
        notice:
          "Click Connect YouTube (Full Access) on the Accounts page to grant Analytics access.",
      });
    }

    const range = req.nextUrl.searchParams.get("range") || "28d";
    const { startDate, endDate } = getDateRangeBounds(range);

    // 1. Channel info + uploads playlist
    const chRes = await fetchWithTimeout(
      "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,contentDetails&mine=true",
      { headers: { Authorization: `Bearer ${token}` } },
      7000,
    );
    if (!chRes.ok) {
      const errJson = (await chRes.json().catch(() => ({}))) as {
        error?: { message?: string };
      };
      return NextResponse.json({
        connected: false,
        notice:
          errJson?.error?.message || "Failed to load YouTube channel details.",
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
        statistics?: {
          subscriberCount?: string;
          viewCount?: string;
          videoCount?: string;
        };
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
    const page = req.nextUrl.searchParams.get("page") || "";
    let nextPage: string | undefined;
    const [videosRaw, dailyRep, trafficRep, geoRep, deviceRep, perVideoRep] =
      await Promise.all([
        (async () => {
          if (!uploadsId) return [];
          const plRes = await fetchWithTimeout(
            `https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&maxResults=50&playlistId=${encodeURIComponent(uploadsId)}&pageToken=${encodeURIComponent(page)}`,
            { headers: { Authorization: `Bearer ${token}` } },
            7000,
          );
          if (!plRes.ok) throw new Error("Uploads unavailable");
          const plData = (await plRes.json()) as {
            nextPageToken?: string;
            items?: Array<{ contentDetails?: { videoId?: string } }>;
          };
          nextPage = plData.nextPageToken;

          const ids = (plData.items || [])
            .map((i) => i.contentDetails?.videoId)
            .filter((v): v is string => Boolean(v));
          if (ids.length === 0) return [];
          const vRes = await fetchWithTimeout(
            `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics,contentDetails&id=${encodeURIComponent(ids.join(","))}`,
            { headers: { Authorization: `Bearer ${token}` } },
            7000,
          );
          if (!vRes.ok) throw new Error("Video metadata unavailable");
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
              statistics?: {
                viewCount?: string;
                likeCount?: string;
                commentCount?: string;
              };
              contentDetails?: { duration?: string };
            }>;
          };
          return (vData.items || []).map((v, i) => {
            const dur = parseIsoDuration(v.contentDetails?.duration);
            const views = Number(v.statistics?.viewCount || 0);
            const likes = Number(v.statistics?.likeCount || 0);
            const comments = Number(v.statistics?.commentCount || 0);

            const thumbnailUrl =
              v.snippet?.thumbnails?.medium?.url ||
              v.snippet?.thumbnails?.high?.url ||
              v.snippet?.thumbnails?.default?.url ||
              `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`;
            return {
              id: v.id,
              title: v.snippet?.title || "Untitled video",
              format: "video",
              durationLabel: dur.label,
              publishedAt: v.snippet?.publishedAt
                ? new Date(v.snippet.publishedAt).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })
                : "—",
              lifetimeViews: views,
              views: null,

              watchHours: 0,
              subscribersDelta: 0,
              avgViewPct: 0,
              likes,
              comments,
              permalink: `https://www.youtube.com/watch?v=${v.id}`,
              platform: "youtube" as const,
              thumbnailUrl,
              thumbGradient: [PALETTE[i % PALETTE.length], "#0f172a"] as [
                string,
                string,
              ],
            };
          });
        })(),
        queryYouTubeAnalytics(token, {
          startDate,
          endDate,
          dimensions: "day",
          metrics:
            "views,estimatedMinutesWatched,subscribersGained,subscribersLost,likes",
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
          metrics:
            "views,estimatedMinutesWatched,subscribersGained,averageViewPercentage",
          sort: "-views",
          maxResults: "50",
        }),
      ]);

    const videoStatsMap = new Map<
      string,
      {
        views: number;
        watchHours: number;
        subscribersDelta: number;
        avgViewPct: number;
      }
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
        views: st.views,
        watchHours: st.watchHours,
        subscribersDelta: st.subscribersDelta,
        avgViewPct: st.avgViewPct,
      };
    });

    const dailySeries = dailyRep.rows.map((r) => {
      const dateStr = String(r[0]);
      const d = new Date(`${dateStr}T12:00:00Z`);
      return {
        date: dateStr,
        label: d.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        }),
        value: Number(r[1] || 0),
        watchHours: Number(r[2] || 0) / 60,
        subsNet: Number(r[3] || 0) - Number(r[4] || 0),
        likes: Number(r[5] || 0),
      };
    });

    const totalViewsRange = dailySeries.reduce((s, p) => s + p.value, 0);
    const totalWatchHoursRange = Number(
      dailySeries.reduce((s, p) => s + p.watchHours, 0).toFixed(1),
    );
    const totalSubsDelta = dailySeries.reduce((s, p) => s + p.subsNet, 0);

    const mapSegments = (
      rows: (string | number)[][],
      labelMap?: Record<string, string>,
    ) => {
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
          handle:
            ch.snippet?.customUrl ||
            `@${(ch.snippet?.title || "channel").replace(/\s+/g, "")}`,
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
        },
        dailySeries,
        nextPage,
        videoNotice: perVideoRep.error,
        videos: videosList,
        trafficSources,
        geographies,
        deviceTypes,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
    if (refreshed) {
      setHttpCookie(
        res,
        TOKEN_COOKIE,
        signToken(refreshed, getSecret()),
        SESSION_TTL_SEC,
        req,
      );
    }
    return res;
  }

  // Single YouTube Video Insights (real per-video daily trend + traffic sources)
  if (method === "GET" && route === "/youtube/video-insights") {
    const videoId = req.nextUrl.searchParams.get("videoId") || "";
    if (!session || !videoId) {
      return NextResponse.json(
        { ok: false, error: "Missing session or videoId" },
        { status: 400 },
      );
    }
    const { token, refreshed } = await getValidAccessToken(req);
    if (!token) {
      return NextResponse.json(
        { ok: false, error: "YouTube token unavailable" },
        { status: 401 },
      );
    }
    const range = req.nextUrl.searchParams.get("range") || "28d";
    const { startDate, endDate } = getDateRangeBounds(range);
    const [dailyRep, trafficRep] = await Promise.all([
      queryYouTubeAnalytics(token, {
        startDate,
        endDate,
        dimensions: "day",
        metrics:
          "views,estimatedMinutesWatched,subscribersGained,averageViewPercentage,likes",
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
      const d = new Date(`${dateStr}T12:00:00Z`);
      return {
        date: dateStr,
        label: d.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        }),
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
      { headers: { "Cache-Control": "no-store" } },
    );
    if (refreshed) {
      setHttpCookie(
        res,
        TOKEN_COOKIE,
        signToken(refreshed, getSecret()),
        SESSION_TTL_SEC,
        req,
      );
    }
    return res;
  }

  // Real Instagram & Facebook Insights (Meta Graph API v21.0)
  if (method === "GET" && route === "/meta/insights") {
    if (!session) {
      return NextResponse.json({
        connected: false,
        notice:
          "Sign in and connect an Instagram or Facebook account on the Accounts page.",
      });
    }
    const metaTok = readMetaTokenCookie(req);
    if (!metaTok?.accessToken) {
      return NextResponse.json({
        connected: false,
        notice:
          "Reconnect your Instagram or Facebook account on the Accounts page to refresh Meta insights.",
      });
    }
    const accountId = req.nextUrl.searchParams.get("accountId") || "";
    const range = req.nextUrl.searchParams.get("range") || "28d";
    const { startDate, endDate } = getDateRangeBounds(range);
    const targetAcc =
      accounts.find(
        (a) =>
          a.id === accountId &&
          (a.platform === "instagram" || a.platform === "facebook"),
      ) ||
      accounts.find(
        (a) => a.platform === "instagram" || a.platform === "facebook",
      );
    if (!targetAcc) {
      return NextResponse.json({
        connected: false,
        notice:
          "No connected Instagram or Facebook account found. Add one on the Accounts page.",
      });
    }

    if (targetAcc.platform === "instagram") {
      const [profRes, metrics] = await Promise.all([
        fetchWithTimeout(
          `https://graph.facebook.com/v22.0/${encodeURIComponent(targetAcc.externalId)}?fields=id,username,name,profile_picture_url,followers_count,media_count&access_token=${encodeURIComponent(metaTok.accessToken)}`,
          undefined,
          7000,
        ),
        fetchInstagramAccountMetrics(
          targetAcc.externalId,
          metaTok.accessToken,
          50,
        ),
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
      const dayBuckets = new Map<
        string,
        { views: number; likes: number; count: number }
      >();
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
          const d = new Date(`${dateStr}T12:00:00Z`);
          return {
            date: dateStr,
            label: d.toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
            }),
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
      const reelsViews = metrics.media
        .filter((m) => m.format === "short")
        .reduce((s, m) => s + m.views, 0);
      const postsViews = metrics.media
        .filter((m) => m.format !== "short")
        .reduce((s, m) => s + m.views, 0);
      const fmtSum = reelsViews + postsViews;
      const trafficSources =
        fmtSum > 0
          ? [
              ...(reelsViews > 0
                ? [
                    {
                      key: "REELS",
                      label: "Instagram Reels",
                      value: reelsViews,
                      pct: Number(((reelsViews / fmtSum) * 100).toFixed(1)),
                      color: PALETTE[0],
                    },
                  ]
                : []),
              ...(postsViews > 0
                ? [
                    {
                      key: "POSTS",
                      label: "Feed Posts & Carousels",
                      value: postsViews,
                      pct: Number(((postsViews / fmtSum) * 100).toFixed(1)),
                      color: PALETTE[1],
                    },
                  ]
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
            totalSubscribers: Number(
              prof?.followers_count ?? targetAcc.followers ?? 0,
            ),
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
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    // Facebook Page Insights
    const vidRes = await fetchWithTimeout(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(targetAcc.externalId)}/videos?fields=id,title,description,length,created_time,permalink_url,views,picture,likes.summary(true),comments.summary(true)&limit=50&access_token=${encodeURIComponent(metaTok.accessToken)}`,
      undefined,
      8000,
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
        title:
          v.title ||
          (v.description || "").slice(0, 80) ||
          `Facebook Video ${i + 1}`,
        format: "video",
        durationLabel:
          secs > 0 ? `${m}:${String(s).padStart(2, "0")}` : "Video",
        publishedAt: v.created_time
          ? new Date(v.created_time).toLocaleDateString("en-US", {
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
        permalink: v.permalink_url
          ? `https://www.facebook.com${v.permalink_url}`
          : undefined,
        platform: "facebook" as const,
        thumbnailUrl: v.picture,
        thumbGradient: [PALETTE[i % PALETTE.length], "#0f172a"] as [
          string,
          string,
        ],
        live48hBars: Array(16).fill(0),
        live60mBars: Array(12).fill(0),
        live48hViews: null,
        live60mViews: 0,
      };
    });
    const fbTotalViews = fbVideos.reduce((s, v) => s + v.views, 0);
    return NextResponse.json(
      {
        connected: true,
        platform: "facebook",
        notice: !vidRes.ok
          ? "Facebook Page video insights require Page access token permissions."
          : undefined,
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
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  if (method === "GET" && route === "/cron/snapshot") {
    const secret = process.env.CRON_SECRET;
    if (!secret || req.headers.get("authorization") !== "Bearer " + secret)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    if (!getSupabaseConfig()) {
      return NextResponse.json(
        { ok: false, error: "Supabase not configured" },
        { status: 500 },
      );
    }
    const chRes = await sbFetch(
      "tracked_channels?select=channel_id,title,handle,avatar_url,refresh_token&limit=50",
    );
    if (!chRes?.ok) {
      return NextResponse.json(
        { ok: false, error: "Failed to read tracked_channels" },
        { status: 500 },
      );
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
    for (const row of tracked) {
      try {
        // Numeric channel_id = Instagram Business/Creator ID; refresh_token holds Meta access token
        if (/^\d+$/.test(row.channel_id)) {
          const metrics = await fetchInstagramAccountMetrics(
            row.channel_id,
            row.refresh_token,
            50,
          );
          if (metrics.error && metrics.totalViews === 0) continue;
          const wrote = await recordChannelSnapshot({
            id: `cron_${row.channel_id}`,
            platform: "instagram",
            handle: row.handle || "",
            displayName: row.title,
            externalId: row.channel_id,
            status: "live",
            followers: 0,
            totalViews: metrics.totalViews,
            videoCount: metrics.mediaCount,
            viewsLast48h: metrics.viewsLast48h,
            liveViewsPerMin: 0,
            engagementRatePct: metrics.engagementRatePct,
            lastSyncedAt: new Date().toISOString(),
          });
          if (wrote) updated += 1;
          continue;
        }
        if (!clientId || !clientSecret) continue;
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
          6000,
        );
        if (!tokRes.ok) continue;
        const tok = (await tokRes.json()) as { access_token?: string };
        if (!tok.access_token) continue;
        const ytRes = await fetchWithTimeout(
          `https://www.googleapis.com/youtube/v3/channels?part=statistics&id=${encodeURIComponent(row.channel_id)}`,
          { headers: { Authorization: `Bearer ${tok.access_token}` } },
          6000,
        );
        if (!ytRes.ok) continue;
        const ytJson = (await ytRes.json()) as {
          items?: Array<{
            statistics?: {
              viewCount?: string;
              subscriberCount?: string;
              videoCount?: string;
            };
          }>;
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
    return NextResponse.json(
      {
        ok: true,
        tracked: tracked.length,
        updated,
        at: new Date().toISOString(),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  if (
    (method === "GET" && route === "/live/pulse") ||
    (method === "POST" && route === "/live/sync")
  ) {
    const accountId = req.nextUrl.searchParams.get("accountId") || "all";
    let youtubeSyncError: string | undefined;
    let refreshedTokens: OAuthTokens | undefined;
    let dailyVelocity: Array<{
      label: string;
      youtube: number;
      instagram: number;
      facebook: number;
      total: number;
    }> = [];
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
            label: d.toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
            }),
            youtube: v,
            instagram: 0,
            facebook: 0,
            total: v,
          };
        });

        const srcSum = srcRep.rows.reduce(
          (acc, r) => acc + Number(r[1] || 0),
          0,
        );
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
    const trackedAccounts = accounts.filter(
      (a) =>
        (a.platform === "youtube" || a.platform === "instagram") &&
        a.status === "live" &&
        a.externalId,
    );
    if (session && trackedAccounts.length > 0) {
      const tokCookie = readTokenCookie(req);
      const metaTok = readMetaTokenCookie(req);
      await Promise.all([
        upsertTrackedChannels(
          trackedAccounts.map((acc) => ({
            channelId: acc.externalId,
            userId: session.id,
            title: acc.displayName,
            handle: acc.handle,
            avatarUrl: acc.avatarUrl,
            refreshToken:
              acc.platform === "youtube"
                ? tokCookie?.refreshToken
                : metaTok?.accessToken,
          })),
        ),
        recordChannelSnapshots(trackedAccounts),
      ]);
    }
    if (
      accountId !== "all" &&
      !accounts.some((a) => a.id === accountId && a.platform === "youtube")
    ) {
      dailyVelocity = [];
      realSources = [];
    }
    const targetAccounts =
      accountId && accountId !== "all"
        ? trackedAccounts.filter((a) => a.id === accountId)
        : trackedAccounts;
    const liveTracking = await loadLiveSnapshotMetrics(
      targetAccounts.map((a) => ({
        externalId: a.externalId,
        platform: a.platform,
      })),
    );
    if (liveTracking.perChannel) {
      accounts = accounts.map((a) => {
        const ch = liveTracking.perChannel?.[a.externalId];
        if (!ch) return { ...a, liveViewsPerMin: 0, viewsLast48h: 0 };
        return {
          ...a,
          liveViewsPerMin: ch.viewsPerMin,
          viewsLast48h: ch.views48h,
        };
      });
    }

    const res = NextResponse.json(
      {
        ...buildPulse(
          accounts,
          accountId,
          dailyVelocity,
          realSources,
          liveTracking,
        ),
        youtubeSyncError,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
    if (session) writeAccountsCookie(res, session.id, accounts, req);
    if (refreshedTokens) {
      setHttpCookie(
        res,
        TOKEN_COOKIE,
        signToken(refreshedTokens, getSecret()),
        SESSION_TTL_SEC,
        req,
      );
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
      { headers: { "Cache-Control": "no-store" } },
    );
    if (session) writeAccountsCookie(res, session.id, accounts, req);
    if (refreshedTokens) {
      setHttpCookie(
        res,
        TOKEN_COOKIE,
        signToken(refreshedTokens, getSecret()),
        SESSION_TTL_SEC,
        req,
      );
    }
    return res;
  }

  if (method === "PATCH" && route.startsWith("/accounts/")) {
    if (!session)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const id = route.slice("/accounts/".length);
    const acc = accounts.find((a) => a.id === id);
    if (!acc)
      return NextResponse.json({ error: "Account not found" }, { status: 404 });
    const body = (await req
      .json()
      .catch(() => ({}))) as Partial<ConnectedAccount>;
    if (body.status === "paused" && !(await pauseJobs(session.id, id)))
      return NextResponse.json(
        { error: "Queue busy or unavailable. Try again." },
        { status: 409 },
      );

    if (body.status === "paused" || body.status === "live") {
      acc.status = body.status;
    }
    const res = NextResponse.json({ account: acc });
    writeAccountsCookie(res, session.id, accounts, req);
    return res;
  }

  if (method === "DELETE" && route.startsWith("/accounts/")) {
    if (!session)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const id = route.slice("/accounts/".length);
    const nextAccounts = accounts.filter((a) => a.id !== id);
    if (nextAccounts.length === accounts.length) {
      return NextResponse.json({ error: "Account not found" }, { status: 404 });
    }
    const acc = accounts.find((a) => a.id === id)!;
    if (!(await pauseJobs(session.id, id, true)))
      return NextResponse.json(
        { error: "Queue busy or unavailable. Try again." },
        { status: 409 },
      );
    const removed = await sbFetch(
      "tracked_channels?user_id=eq." +
        encodeURIComponent(session.id) +
        "&channel_id=eq." +
        encodeURIComponent(acc.externalId),
      { method: "DELETE" },
    );
    if (getSupabaseConfig() && !removed?.ok)
      return NextResponse.json(
        { error: "Unable to remove tracking." },
        { status: 503 },
      );
    const res = new NextResponse(null, { status: 204 });
    if (acc.platform === "youtube")
      setHttpCookie(res, TOKEN_COOKIE, "", 0, req);
    else if (!nextAccounts.some((a) => a.platform !== "youtube"))
      setHttpCookie(res, META_TOKEN_COOKIE, "", 0, req);
    writeAccountsCookie(res, session.id, nextAccounts, req);

    return res;
  }

  // Real YouTube Channel Video Management (List, Edit, Delete)
  if (method === "GET" && route === "/youtube/videos") {
    if (!session)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { token } = await getValidAccessToken(req);
    if (!token)
      return NextResponse.json(
        { error: "YouTube OAuth token missing. Reconnect Google." },
        { status: 401 },
      );

    const chRes = await fetchWithTimeout(
      "https://www.googleapis.com/youtube/v3/channels?part=contentDetails&mine=true",
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (!chRes.ok) {
      return NextResponse.json(
        { error: "Failed to read YouTube channel details" },
        { status: chRes.status },
      );
    }
    const chData = (await chRes.json()) as {
      items?: Array<{
        contentDetails?: { relatedPlaylists?: { uploads?: string } };
      }>;
    };
    const uploadsId =
      chData.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
    if (!uploadsId) return NextResponse.json({ videos: [] });

    const plRes = await fetchWithTimeout(
      `https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&maxResults=50&playlistId=${encodeURIComponent(uploadsId)}&pageToken=${encodeURIComponent(req.nextUrl.searchParams.get("page") || "")}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (!plRes.ok) return NextResponse.json({ videos: [] });
    const plData = (await plRes.json()) as {
      nextPageToken?: string;
      items?: Array<{ contentDetails?: { videoId?: string } }>;
    };
    const ids = (plData.items || [])
      .map((i) => i.contentDetails?.videoId)
      .filter((v): v is string => Boolean(v));
    if (ids.length === 0) return NextResponse.json({ videos: [] });

    const vidRes = await fetchWithTimeout(
      `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics,status,contentDetails&id=${encodeURIComponent(ids.join(","))}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (!vidRes.ok) return NextResponse.json({ videos: [] });
    const vidData = await vidRes.json();
    return NextResponse.json({
      videos: vidData.items || [],
      nextPage: plData.nextPageToken,
    });
  }

  if (method === "PATCH" && route.startsWith("/youtube/videos/")) {
    if (!session)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { token } = await getValidAccessToken(req);
    if (!token)
      return NextResponse.json(
        { error: "YouTube OAuth token missing. Reconnect Google." },
        { status: 401 },
      );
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
    if (
      body.title !== undefined ||
      body.description !== undefined ||
      body.tags !== undefined ||
      body.categoryId !== undefined
    ) {
      const prior = await fetchWithTimeout(
        "https://www.googleapis.com/youtube/v3/videos?part=snippet&id=" +
          encodeURIComponent(videoId),
        { headers: { Authorization: "Bearer " + token } },
      );
      const snippet = prior.ok
        ? (await prior.json()).items?.[0]?.snippet
        : null;
      if (!snippet)
        return NextResponse.json(
          { error: "Original metadata unavailable" },
          { status: 409 },
        );
      parts.push("snippet");
      payload.snippet = {
        title: body.title ?? snippet.title,
        description: body.description ?? snippet.description,
        tags: body.tags ?? snippet.tags,
        categoryId: body.categoryId || snippet.categoryId,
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
      },
    );
    const data = await ytRes.json().catch(() => ({}));
    if (!ytRes.ok) {
      return NextResponse.json(
        { error: data?.error?.message || "Failed to update YouTube video" },
        { status: ytRes.status },
      );
    }
    return NextResponse.json({ video: data });
  }

  if (method === "DELETE" && route.startsWith("/youtube/videos/")) {
    if (!session)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { token } = await getValidAccessToken(req);
    if (!token)
      return NextResponse.json(
        { error: "YouTube OAuth token missing. Reconnect Google." },
        { status: 401 },
      );
    const videoId = route.slice("/youtube/videos/".length);

    const ytRes = await fetchWithTimeout(
      `https://www.googleapis.com/youtube/v3/videos?id=${encodeURIComponent(videoId)}`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      },
    );
    if (!ytRes.ok) {
      const data = await ytRes.json().catch(() => ({}));
      return NextResponse.json(
        { error: data?.error?.message || "Failed to delete YouTube video" },
        { status: ytRes.status },
      );
    }
    return new NextResponse(null, { status: 204 });
  }

  return NextResponse.json(
    { error: `Route not found: ${method} /api${route}` },
    { status: 404 },
  );
}

async function handle(
  req: NextRequest,
  ctx: { params: Promise<{ path: string[] }> },
) {
  const requestId = crypto.randomUUID();
  const segments = (await ctx.params).path || [];
  const route = "/" + segments.join("/");
  const operation = segments
    .slice(0, 2)
    .map((part, index) =>
      index === 1 && ["accounts", "schedules"].includes(segments[0])
        ? ":id"
        : /^[a-z]+(?:-[a-z]+)*$/.test(part) && part.length <= 25
          ? part
          : ":id",
    )
    .join("/");
  return observe(req.method, operation, requestId, async () => {
    let response: NextResponse;
    try {
      const allowed = await takeRate(req, readSession(req), route);
      if (allowed === null)
        response = NextResponse.json(
          { error: "Request protection temporarily unavailable." },
          { status: 503 },
        );
      else if (!allowed)
        response = NextResponse.json(
          { error: "Too many requests." },
          { status: 429, headers: { "Retry-After": "60" } },
        );
      else response = await dispatch(req, ctx);
    } catch {
      response = NextResponse.json(
        { error: "Request failed.", requestId },
        { status: 500 },
      );
    }
    response.headers.set("X-Request-Id", requestId);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  });
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
