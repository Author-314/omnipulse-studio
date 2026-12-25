import { fetchWithTimeout } from "./cookies";
import type { ConnectedAccount, LiveTrackingStats, Platform } from "./types";

// ─── Supabase PostgREST Live Snapshot Helpers (zero extra dependencies) ──────
export function getSupabaseConfig(): { url: string; key: string } | null {
  const url = (
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    ""
  ).replace(/\/$/, "");
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    "";
  if (!url || !key) return null;
  return { url, key };
}

export async function sbFetch(
  path: string,
  init?: RequestInit,
): Promise<Response | null> {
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
      5000,
    );
  } catch {
    return null;
  }
}

type TrackedChannel = {
  channelId: string;
  userId: string;
  title: string;
  handle: string;
  avatarUrl?: string;
  refreshToken?: string;
};

export async function upsertTrackedChannels(channels: TrackedChannel[]) {
  const rows = channels
    .filter((channel) => channel.refreshToken)
    .map((channel) => ({
      channel_id: channel.channelId,
      user_id: channel.userId,
      title: channel.title,
      handle: channel.handle,
      avatar_url: channel.avatarUrl || null,
      refresh_token: channel.refreshToken,
      updated_at: new Date().toISOString(),
    }));
  if (!rows.length) return;
  await sbFetch("tracked_channels?on_conflict=channel_id", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify(rows),
  });
}

export async function upsertTrackedChannel(channel: TrackedChannel) {
  await upsertTrackedChannels([channel]);
}

export async function recordChannelSnapshots(accounts: ConnectedAccount[]) {
  const channels = new Map(
    accounts
      .filter(
        (account) =>
          (account.platform === "youtube" ||
            account.platform === "instagram") &&
          account.externalId,
      )
      .map((account) => [account.externalId, account]),
  );
  if (!channels.size) return 0;
  const response = await sbFetch("rpc/studio_snapshots", {
    method: "POST",
    body: JSON.stringify({
      p_rows: Array.from(channels.values(), (acc) => ({
        channel_id: acc.externalId,
        views: acc.totalViews || 0,
        subscribers: acc.followers || 0,
        video_count: acc.videoCount || 0,
      })),
    }),
  });
  return response?.ok ? Number(await response.json()) : 0;
}

export async function recordChannelSnapshot(account: ConnectedAccount) {
  return Boolean(await recordChannelSnapshots([account]));
}

export async function loadLiveSnapshotMetrics(
  targets: Array<{ externalId: string; platform: Platform }>,
): Promise<LiveTrackingStats> {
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
  const emptyStats: LiveTrackingStats = {
    enabled,
    snapshotCount: 0,
    trackingSince: null,
    lastSnapshotAt: null,
    viewsLast60m: 0,
    viewsLast48hSnapshot: 0,
    viewsPerMin: 0,
    viewsPerSec: 0,
    buckets60m: emptyBuckets,
    perChannel: {},
  };
  if (!enabled || targets.length === 0) return emptyStats;

  const platformById = new Map<string, Platform>();
  for (const t of targets) {
    if (t.externalId) platformById.set(t.externalId, t.platform);
  }
  const channelIds = [...platformById.keys()];
  if (channelIds.length === 0) return emptyStats;

  const since48h = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
  const inClause = channelIds
    .map((id) => `"${id.replace(/"/g, "")}"`)
    .join(",");
  const rows: Array<{
    channel_id: string;
    views: number;
    captured_at: string;
  }> = [];
  const end = encodeURIComponent(new Date().toISOString());
  for (let offset = 0; ; offset += 500) {
    const res = await sbFetch(
      `channel_snapshots?channel_id=in.(${encodeURIComponent(inClause)})&captured_at=gte.${encodeURIComponent(since48h)}&captured_at=lte.${end}&select=channel_id,views,captured_at&order=captured_at.asc,id.asc&limit=500&offset=${offset}`,
    );
    if (!res?.ok) return emptyStats;
    const page = await res.json();
    rows.push(...page);
    if (page.length < 500) break;
  }
  if (rows.length === 0) return emptyStats;

  const byCh = new Map<string, Array<{ views: number; ts: number }>>();
  for (const r of rows) {
    const list = byCh.get(r.channel_id) || [];
    list.push({
      views: Number(r.views || 0),
      ts: new Date(r.captured_at).getTime(),
    });
    byCh.set(r.channel_id, list);
  }

  const now = Date.now();
  const oneHourAgo = now - 60 * 60 * 1000;
  let viewsLast48hSnapshot = 0;
  let viewsLast60m = 0;
  let rate = 0;
  const bucketYT = Array(12).fill(0) as number[];
  const bucketIG = Array(12).fill(0) as number[];
  const bucketFB = Array(12).fill(0) as number[];
  const perChannel: Record<string, { views48h: number; viewsPerMin: number }> =
    {};

  for (const [chId, pts] of byCh.entries()) {
    if (pts.length < 2) continue;
    const platform = platformById.get(chId) || "youtube";
    const first = pts[0];
    const last = pts[pts.length - 1];
    const ch48h = Math.max(0, last.views - first.views);
    viewsLast48hSnapshot += ch48h;

    const recentPts = pts.filter((p) => p.ts >= oneHourAgo);
    if (recentPts.length >= 2) {
      viewsLast60m += Math.max(
        0,
        recentPts[recentPts.length - 1].views - recentPts[0].views,
      );
    }
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const cur = pts[i];
      if (prev.ts < oneHourAgo) continue;
      const delta = Math.max(0, cur.views - prev.views);
      const minsAgo = (now - cur.ts) / 60_000;
      const idx = Math.min(11, Math.max(0, 11 - Math.floor(minsAgo / 5)));
      if (platform === "instagram") bucketIG[idx] += delta;
      else if (platform === "facebook") bucketFB[idx] += delta;
      else bucketYT[idx] += delta;
    }

    const refPt = recentPts.length >= 2 ? recentPts[0] : last;
    const elapsedMin = Math.max(1, (last.ts - refPt.ts) / 60_000);
    const chDelta = Math.max(0, last.views - refPt.views);
    const chRate = Number((chDelta / elapsedMin).toFixed(2));
    perChannel[chId] = { views48h: ch48h, viewsPerMin: chRate };
    rate += chRate;
  }

  const viewsPerMin = Number(rate.toFixed(2));
  const viewsPerSec = Number((viewsPerMin / 60).toFixed(4));
  const buckets60m = Array.from({ length: 12 }, (_, idx) => {
    const minsAgo = (11 - idx) * 5;
    const youtube = bucketYT[idx];
    const instagram = bucketIG[idx];
    const facebook = bucketFB[idx];
    return {
      label: minsAgo === 0 ? "Now" : `-${minsAgo}m`,
      youtube,
      instagram,
      facebook,
      total: youtube + instagram + facebook,
    };
  });

  return {
    enabled,
    snapshotCount: rows.length,
    trackingSince: rows[0]?.captured_at || null,
    lastSnapshotAt: rows[rows.length - 1]?.captured_at || null,
    viewsLast60m,
    viewsLast48hSnapshot,
    viewsPerMin,
    viewsPerSec,
    buckets60m,
    perChannel,
  };
}
