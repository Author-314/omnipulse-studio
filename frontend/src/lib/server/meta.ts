import { NextRequest } from "next/server";
import { fetchWithTimeout, getInstagramUnifiedConfigId, readMetaTokenCookie } from "./cookies";
import { PALETTE, type ConnectedAccount, type IgMediaParsed } from "./types";

export async function fetchInstagramAccountMetrics(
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

export async function refreshMetaAccounts(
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
        if (metrics.error && !firstErr) {
          const isPermErr = metrics.error.includes("(#10)") || metrics.error.toLowerCase().includes("does not have permission");
          firstErr = isPermErr
            ? `Instagram insights: ${metrics.error} — Accept the pending Instagram Tester invite in Instagram app → Settings → Website permissions → Tester Invites, verify instagram_manage_insights is checked in Meta config ${getInstagramUnifiedConfigId()}, then reconnect Instagram.`
            : `Instagram insights: ${metrics.error}`;
        }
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
