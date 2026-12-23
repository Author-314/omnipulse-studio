"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertCircle, RefreshCw, TrendingUp } from "lucide-react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PLATFORM_META, apiFetch, fmtCompact, type Platform } from "@/lib/api";

interface LivePulseData {
  syncedAt: string;
  nextSyncAt: string;
  intervalSec: number;
  totalLiveViews48h: number;
  totalChannelViews?: number;
  totalFollowers?: number;
  deltaSinceLastSync: number;
  youtubeSyncError?: string;
  byPlatform: Record<Platform, { views48h: number; totalViews?: number; delta: number; accounts: number }>;
  buckets60m: { label: string; youtube: number; instagram: number; facebook: number; total: number }[];
  dailyVelocity?: { label: string; youtube: number; instagram: number; facebook: number; total: number }[];
  liveTracking?: {
    enabled: boolean;
    snapshotCount: number;
    trackingSince: string | null;
    viewsLast60m: number;
    viewsLast48hSnapshot: number;
    viewsPerMin: number;
    viewsPerSec: number;
  };
  liveSources: {
    key: string;
    label: string;
    platform: Platform;
    views: number;
    liveDelta: number;
    sharePct: number;
    avgDurationSec: number;
    color: string;
  }[];
  activeAccounts: {
    id: string;
    platform: Platform;
    handle: string;
    displayName: string;
    avatarUrl?: string;
    status: string;
    followers: number;
    totalViews?: number;
    viewsLast48h: number;
    liveViewsPerMin: number;
    lastSyncedAt: string;
  }[];
}

export default function LivePulsePage() {
  const [pulse, setPulse] = useState<LivePulseData | null>(null);
  const [accountId, setAccountId] = useState("all");
  const [syncing, setSyncing] = useState(false);
  const [countdown, setCountdown] = useState(60);
  const [chartMode, setChartMode] = useState<"live60m" | "daily14d">("daily14d");
  const [liveDisplayViews, setLiveDisplayViews] = useState<number>(0);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const load = () =>
      apiFetch<LivePulseData>(`/api/live/pulse?accountId=${encodeURIComponent(accountId)}`)
        .then((d) => active && (setPulse(d), setError("")))
        .catch((e) => active && setError(e.message));

    load();
    const pollId = setInterval(load, 60_000);
    return () => {
      active = false;
      clearInterval(pollId);
    };
  }, [accountId]);

  useEffect(() => {
    if (!pulse) return;
    setLiveDisplayViews(pulse.totalChannelViews ?? 0);
    if ((pulse.liveTracking?.viewsLast60m ?? 0) > 0) {
      setChartMode("live60m");
    }
    const ratePerSec = pulse.liveTracking?.viewsPerSec ?? 0;
    const tick = () => {
      const rem = Math.max(0, Math.round((new Date(pulse.nextSyncAt).getTime() - Date.now()) / 1000));
      setCountdown(rem);
      if (ratePerSec > 0) {
        setLiveDisplayViews((prev) => prev + ratePerSec);
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [pulse]);

  const handleManualSync = async () => {
    setSyncing(true);
    try {
      const updated = await apiFetch<LivePulseData>("/api/live/sync", { method: "POST" });
      if (accountId === "all") setPulse(updated);
      else setPulse(await apiFetch<LivePulseData>(`/api/live/pulse?accountId=${encodeURIComponent(accountId)}`));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  };

  if (error) {
    return (
      <div className="studio-card p-6 text-sm text-rose-300 border-rose-500/30">
        Unable to load dashboard ({error}). Refresh or check your API deployment.
      </div>
    );
  }

  if (!pulse) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-56 rounded-md bg-[#0f1011] animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="studio-card h-28 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const hasDaily = Boolean(pulse.dailyVelocity && pulse.dailyVelocity.length > 0);
  const chartSeries =
    chartMode === "live60m" || !hasDaily ? pulse.buckets60m : pulse.dailyVelocity || pulse.buckets60m;
  const chartTitle =
    chartMode === "live60m" || !hasDaily
      ? "Live view velocity (last 60m)"
      : "Daily view velocity (last 14 days)";
  const lt = pulse.liveTracking;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-[#f7f8f8]">Dashboard</h1>
          <span className="inline-flex items-center gap-1.5 text-xs font-mono-num px-2.5 py-1 rounded-full bg-[#141516] border border-[#23252a] text-[#8a8f98]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#27a644]" />
            Sync in {countdown}s
          </span>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            className="bg-[#0f1011] border border-[#23252a] hover:border-[#34343a] rounded-md px-3 py-2 text-xs text-[#f7f8f8] transition-colors"
          >
            <option value="all">All accounts ({pulse.activeAccounts.length})</option>
            {pulse.activeAccounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.handle} ({PLATFORM_META[a.platform].label})
              </option>
            ))}
          </select>

          <button
            onClick={handleManualSync}
            disabled={syncing}
            className="btn-primary inline-flex items-center gap-1.5 text-xs px-3.5 py-2 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
            Sync now
          </button>
        </div>
      </header>

      {pulse.youtubeSyncError && (
        <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 px-4 py-3 text-xs text-amber-200 flex items-start gap-2.5 leading-relaxed">
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <span>{pulse.youtubeSyncError}</span>
        </div>
      )}

      <section className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="studio-card-elevated p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-[#8a8f98]">Total views</span>
            {lt?.enabled && (
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#18191a] border border-[#23252a] text-[#8a8f98] font-mono-num">
                {lt.snapshotCount} snaps
              </span>
            )}
          </div>
          <div className="font-mono-num text-2xl md:text-3xl font-semibold mt-2 text-[#f7f8f8]">
            {Math.floor(liveDisplayViews).toLocaleString("en-US")}
          </div>
          <div className="text-xs text-[#27a644] mt-1.5 inline-flex items-center gap-1.5 font-mono-num">
            <TrendingUp className="w-3.5 h-3.5 shrink-0" />
            {lt && lt.viewsPerMin > 0
              ? `+${lt.viewsPerMin}/min · ${fmtCompact(pulse.totalLiveViews48h)} (48h)`
              : `${fmtCompact(pulse.totalLiveViews48h)} in 48h`}
          </div>
        </div>

        {(["youtube", "instagram", "facebook"] as Platform[]).map((p) => {
          const stat = pulse.byPlatform[p];
          return (
            <div key={p} className="studio-card p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#8a8f98]">{PLATFORM_META[p].label}</span>
                <span
                  className="text-[11px] px-2 py-0.5 rounded-full font-medium"
                  style={{ color: PLATFORM_META[p].color, background: PLATFORM_META[p].bg }}
                >
                  {stat.accounts}
                </span>
              </div>
              <div className="font-mono-num text-2xl font-semibold mt-2 text-[#f7f8f8]">
                {fmtCompact(stat.views48h)}
              </div>
              <div className="text-xs text-[#62666d] mt-1.5 font-mono-num">
                {fmtCompact(stat.totalViews ?? 0)} lifetime
              </div>
            </div>
          );
        })}
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="studio-card p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="font-medium text-sm text-[#f7f8f8]">{chartTitle}</h2>
            <div className="flex items-center gap-2.5">
              <div className="inline-flex rounded-full bg-[#010102] p-0.5 border border-[#23252a] text-xs">
                <button
                  type="button"
                  onClick={() => setChartMode("live60m")}
                  className={`px-3 py-1 rounded-full transition-colors ${
                    chartMode === "live60m" ? "bg-[#18191a] text-[#f7f8f8] font-medium" : "text-[#8a8f98] hover:text-[#f7f8f8]"
                  }`}
                >
                  Live 60m
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode("daily14d")}
                  className={`px-3 py-1 rounded-full transition-colors ${
                    chartMode === "daily14d" ? "bg-[#18191a] text-[#f7f8f8] font-medium" : "text-[#8a8f98] hover:text-[#f7f8f8]"
                  }`}
                >
                  14 days
                </button>
              </div>
              <span className="text-xs text-[#62666d] font-mono-num">
                {new Date(pulse.syncedAt).toLocaleTimeString()}
              </span>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartSeries}>
                <defs>
                  <linearGradient id="ytGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#5e6ad2" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#5e6ad2" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="igGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#e57a3a" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#e57a3a" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="fbGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="label" stroke="#62666d" fontSize={11} tickLine={false} axisLine={{ stroke: "#23252a" }} />
                <YAxis stroke="#62666d" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    background: "#141516",
                    border: "1px solid #34343a",
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Area type="monotone" dataKey="youtube" stackId="1" stroke="#5e6ad2" strokeWidth={1.75} fill="url(#ytGrad)" />
                <Area type="monotone" dataKey="instagram" stackId="1" stroke="#e57a3a" strokeWidth={1.75} fill="url(#igGrad)" />
                <Area type="monotone" dataKey="facebook" stackId="1" stroke="#3b82f6" strokeWidth={1.75} fill="url(#fbGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="studio-card p-5">
          <h2 className="font-medium text-sm text-[#f7f8f8] mb-4">Traffic sources (28d)</h2>
          {pulse.liveSources.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-xs text-[#62666d] text-center px-4">
              No traffic source data yet. Click Sync now after connecting a channel.
            </div>
          ) : (
            <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
              {pulse.liveSources.slice(0, 8).map((src) => (
                <div key={src.key}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-[#d0d6e0] truncate">{src.label}</span>
                    <span className="font-mono-num text-[#8a8f98]">
                      {src.sharePct}% <span className="text-[#62666d]">({fmtCompact(src.views)})</span>
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#18191a] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#5e6ad2]"
                      style={{ width: `${Math.min(100, src.sharePct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="studio-card p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-medium text-sm text-[#f7f8f8]">Connected channels</h2>
          <Link href="/accounts" className="text-xs text-[#9aa2e8] hover:text-[#f7f8f8] transition-colors">
            Manage accounts
          </Link>
        </div>
        {pulse.activeAccounts.length === 0 ? (
          <div className="rounded-lg border border-[#23252a] bg-[#141516] p-6 text-center space-y-2">
            <div className="text-sm font-medium text-[#f7f8f8]">No connected channels yet</div>
            <p className="text-xs text-[#8a8f98]">
              Connect YouTube, Instagram, or Facebook on Accounts to populate this dashboard.
            </p>
            <Link
              href="/accounts"
              className="btn-primary inline-flex items-center px-3.5 py-2 text-xs mt-2"
            >
              Go to accounts
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {pulse.activeAccounts.map((acc) => (
              <div key={acc.id} className="rounded-lg border border-[#23252a] bg-[#141516] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span
                    className="text-[11px] font-medium px-2 py-0.5 rounded-full"
                    style={{ color: PLATFORM_META[acc.platform].color, background: PLATFORM_META[acc.platform].bg }}
                  >
                    {PLATFORM_META[acc.platform].label}
                  </span>
                  <span className="text-[11px] text-[#62666d]">{acc.status}</span>
                </div>
                <div className="flex items-center gap-2.5">
                  {acc.avatarUrl ? (
                    <img
                      src={acc.avatarUrl}
                      alt={acc.displayName}
                      referrerPolicy="no-referrer"
                      className="h-8 w-8 rounded-full object-cover border border-[#23252a] shrink-0"
                    />
                  ) : (
                    <div className="h-8 w-8 rounded-full bg-[#18191a] border border-[#34343a] flex items-center justify-center font-medium text-xs text-[#d0d6e0] shrink-0">
                      {acc.displayName.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="font-medium text-sm text-[#f7f8f8] truncate">{acc.displayName}</div>
                    <div className="text-xs text-[#8a8f98] truncate">{acc.handle}</div>
                  </div>
                </div>
                <div className="pt-2.5 border-t border-[#23252a] flex justify-between text-xs font-mono-num">
                  <span className="text-[#d0d6e0]">{fmtCompact(acc.followers)}</span>
                  <span className="text-[#27a644]">{fmtCompact(acc.viewsLast48h)} (48h)</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
