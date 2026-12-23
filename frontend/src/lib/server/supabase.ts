import { fetchWithTimeout } from "./cookies";
import type { ConnectedAccount, LiveTrackingStats } from "./types";

// ─── Supabase PostgREST Live Snapshot Helpers (zero extra dependencies) ──────
export function getSupabaseConfig(): { url: string; key: string } | null {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || "";
  if (!url || !key) return null;
  return { url, key };
}

export async function sbFetch(path: string, init?: RequestInit): Promise<Response | null> {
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

export async function upsertTrackedChannel(params: {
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

export async function recordChannelSnapshot(acc: ConnectedAccount): Promise<boolean> {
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


export async function loadLiveSnapshotMetrics(channelIds: string[]): Promise<LiveTrackingStats> {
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
