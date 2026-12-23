"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertCircle, RefreshCw, Radio, TrendingUp } from "lucide-react";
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
        Unable to load dashboard ({error}). Click refresh or verify your API deployment.
      </div>
    );
  }

  if (!pulse) return <div className="text-sm text-slate-400">Syncing channel dashboard...</div>;

  const hasDaily = Boolean(pulse.dailyVelocity && pulse.dailyVelocity.length > 0);
  const chartSeries =
    chartMode === "live60m" || !hasDaily ? pulse.buckets60m : pulse.dailyVelocity || pulse.buckets60m;
  const chartTitle =
    chartMode === "live60m" || !hasDaily
      ? "Live View Velocity (Last 60m · 1m DB Snapshots)"
      : "Daily View Velocity (Last 14 Days)";
  const lt = pulse.liveTracking;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-emerald-400 font-medium">
            <Radio className="w-3.5 h-3.5 animate-pulse" />
            Live Pulse · Auto-syncs every {pulse.intervalSec}s (next in {countdown}s)
          </div>
          <h1 className="font-display text-2xl md:text-3xl font-bold tracking-tight mt-1">
            Multi-Account Command Center
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            className="bg-[#0d1017] border border-white/15 rounded-xl px-3.5 py-2 text-sm text-white"
          >
            <option value="all">All Connected Accounts ({pulse.activeAccounts.length})</option>
            {pulse.activeAccounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.handle} ({PLATFORM_META[a.platform].label})
              </option>
            ))}
          </select>

          <button
            onClick={handleManualSync}
            disabled={syncing}
            className="btn-aurora inline-flex items-center gap-2 font-semibold text-sm px-4 py-2 rounded-xl disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`} />
            Sync Now
          </button>
        </div>
      </header>

      {pulse.youtubeSyncError && (
        <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 text-xs text-amber-200 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <span>{pulse.youtubeSyncError}</span>
        </div>
      )}

      <section className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="p-[1px] rounded-[18px] bg-gradient-to-br from-[#7c6df6]/55 via-[#38bdf8]/40 to-[#fb7185]/45">
          <div className="rounded-[17px] bg-[#0b0e16] p-5 h-full">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs uppercase tracking-wider text-slate-400">Live Total Views</span>
              {lt?.enabled && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 font-mono-num">
                  {lt.snapshotCount} snap{lt.snapshotCount === 1 ? "" : "s"}
                </span>
              )}
            </div>
            <div className="font-mono-num text-2xl md:text-3xl font-bold mt-2 text-gradient-aurora">
              {Math.floor(liveDisplayViews).toLocaleString("en-US")}
            </div>
            <div className="text-xs text-emerald-400 mt-1.5 inline-flex items-center gap-1.5 font-mono-num">
              <TrendingUp className="w-3.5 h-3.5 shrink-0" />
              {lt && lt.viewsPerMin > 0
                ? `+${lt.viewsPerMin}/min · ${fmtCompact(pulse.totalLiveViews48h)} (48h)`
                : `${fmtCompact(pulse.totalLiveViews48h)} latest 48h views`}
            </div>
          </div>
        </div>

        {(["youtube", "instagram", "facebook"] as Platform[]).map((p) => {
          const stat = pulse.byPlatform[p];
          return (
            <div key={p} className="studio-card p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs uppercase tracking-wider text-slate-400">{PLATFORM_META[p].label}</span>
                <span
                  className="text-[11px] px-2 py-0.5 rounded-full font-medium"
                  style={{ color: PLATFORM_META[p].color, background: PLATFORM_META[p].bg }}
                >
                  {stat.accounts} acct{stat.accounts === 1 ? "" : "s"}
                </span>
              </div>
              <div className="font-mono-num text-2xl font-bold mt-2">{fmtCompact(stat.views48h)}</div>
              <div className="text-xs text-slate-400 mt-1.5 font-mono-num">
                {fmtCompact(stat.totalViews ?? 0)} total views
              </div>
            </div>
          );
        })}
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="studio-card p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="font-display font-semibold text-sm">{chartTitle}</h2>
            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-lg bg-white/[0.04] p-0.5 border border-white/10 text-[11px]">
                <button
                  type="button"
                  onClick={() => setChartMode("live60m")}
                  className={`px-2.5 py-1 rounded-md transition ${
                    chartMode === "live60m" ? "bg-[#7c6df6] text-white font-semibold" : "text-slate-400 hover:text-white"
                  }`}
                >
                  Live 60m
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode("daily14d")}
                  className={`px-2.5 py-1 rounded-md transition ${
                    chartMode === "daily14d" ? "bg-[#7c6df6] text-white font-semibold" : "text-slate-400 hover:text-white"
                  }`}
                >
                  14 Days
                </button>
              </div>
              <span className="text-xs text-slate-400 font-mono-num">
                {new Date(pulse.syncedAt).toLocaleTimeString()}
              </span>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartSeries}>
                <defs>
                  <linearGradient id="ytGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#ff3b5c" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#ff3b5c" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="igGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f97316" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#f97316" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="fbGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="label" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    background: "#0d1017",
                    border: "1px solid rgba(255,255,255,0.14)",
                    borderRadius: 12,
                  }}
                />
                <Area type="monotone" dataKey="youtube" stackId="1" stroke="#ff3b5c" strokeWidth={2} fill="url(#ytGrad)" />
                <Area type="monotone" dataKey="instagram" stackId="1" stroke="#f97316" strokeWidth={2} fill="url(#igGrad)" />
                <Area type="monotone" dataKey="facebook" stackId="1" stroke="#38bdf8" strokeWidth={2} fill="url(#fbGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="studio-card p-5">
          <h2 className="font-display font-semibold text-sm mb-4">Where Views Come From (28d)</h2>
          {pulse.liveSources.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-xs text-slate-400 text-center px-4">
              No traffic source data yet. Click Sync Now after connecting your YouTube channel.
            </div>
          ) : (
            <div className="space-y-3.5 max-h-64 overflow-y-auto pr-1">
              {pulse.liveSources.slice(0, 8).map((src) => (
                <div key={src.key}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-slate-200 truncate">{src.label}</span>
                    <span className="font-mono-num text-slate-400">
                      {src.sharePct}% <span className="text-slate-300">({fmtCompact(src.views)})</span>
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${Math.min(100, src.sharePct)}%`, background: src.color }}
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
          <h2 className="font-display font-semibold text-sm">Connected Channels</h2>
          <Link href="/accounts" className="text-xs text-[#c4b5fd] hover:underline">
            Manage accounts
          </Link>
        </div>
        {pulse.activeAccounts.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-[#090c12] p-6 text-center space-y-2">
            <div className="text-sm font-medium text-white">No connected channels yet</div>
            <p className="text-xs text-slate-400">
              Connect your YouTube channel on the Accounts page to populate your live dashboard.
            </p>
            <Link
              href="/accounts"
              className="btn-aurora inline-flex items-center px-4 py-2 rounded-xl text-xs font-semibold mt-2"
            >
              Go to Accounts
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {pulse.activeAccounts.map((acc) => (
              <div key={acc.id} className="rounded-xl border border-white/10 bg-[#090c12] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span
                    className="text-xs font-medium px-2 py-0.5 rounded-full"
                    style={{ color: PLATFORM_META[acc.platform].color, background: PLATFORM_META[acc.platform].bg }}
                  >
                    {PLATFORM_META[acc.platform].label}
                  </span>
                  <span className="text-[11px] uppercase text-slate-400">{acc.status}</span>
                </div>
                <div className="flex items-center gap-2.5">
                  {acc.avatarUrl ? (
                    <img
                      src={acc.avatarUrl}
                      alt={acc.displayName}
                      referrerPolicy="no-referrer"
                      className="h-9 w-9 rounded-full object-cover ring-1 ring-white/15 shrink-0"
                    />
                  ) : (
                    <div className="h-9 w-9 rounded-full bg-gradient-to-br from-[#7c6df6] to-[#38bdf8] flex items-center justify-center font-bold text-xs text-white shrink-0">
                      {acc.displayName.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="font-semibold text-sm truncate">{acc.displayName}</div>
                    <div className="text-xs text-slate-400 truncate">{acc.handle}</div>
                  </div>
                </div>
                <div className="pt-2 border-t border-white/10 flex justify-between text-xs font-mono-num">
                  <span>{fmtCompact(acc.followers)} subs</span>
                  <span className="text-emerald-400">{fmtCompact(acc.viewsLast48h)} (48h)</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
