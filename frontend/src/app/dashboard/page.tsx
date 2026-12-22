"use client";

import { useEffect, useState } from "react";
import { RefreshCw, Radio, TrendingUp } from "lucide-react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { API_BASE, PLATFORM_META, apiFetch, fmtCompact, type Platform } from "@/lib/api";

interface LivePulseData {
  syncedAt: string;
  nextSyncAt: string;
  intervalSec: number;
  totalLiveViews48h: number;
  deltaSinceLastSync: number;
  byPlatform: Record<Platform, { views48h: number; delta: number; accounts: number }>;
  buckets60m: { label: string; youtube: number; instagram: number; facebook: number; total: number }[];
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
    status: string;
    followers: number;
    viewsLast48h: number;
    liveViewsPerMin: number;
    lastSyncedAt: string;
  }[];
}

export default function LivePulsePage() {
  const [pulse, setPulse] = useState<LivePulseData | null>(null);
  const [accountId, setAccountId] = useState("all");
  const [syncing, setSyncing] = useState(false);
  const [countdown, setCountdown] = useState(90);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const load = () =>
      apiFetch<LivePulseData>(`/api/live/pulse?accountId=${encodeURIComponent(accountId)}`)
        .then((d) => active && (setPulse(d), setError("")))
        .catch((e) => active && setError(e.message));

    load();

    // Use SSE when pointing at a standalone Express backend; poll every 30s on Vercel serverless.
    if (API_BASE) {
      const es = new EventSource(`${API_BASE}/api/live/stream`);
      es.addEventListener("pulse", (ev) => {
        if (!active) return;
        if (accountId === "all") setPulse(JSON.parse(ev.data));
        else load();
      });
      return () => {
        active = false;
        es.close();
      };
    }

    const pollId = setInterval(load, 30_000);
    return () => {
      active = false;
      clearInterval(pollId);
    };
  }, [accountId]);

  useEffect(() => {
    if (!pulse) return;
    const tick = () => {
      const rem = Math.max(0, Math.round((new Date(pulse.nextSyncAt).getTime() - Date.now()) / 1000));
      setCountdown(rem);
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
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  };

  if (error) {
    return (
      <div className="studio-card p-6 text-sm text-rose-300 border-rose-500/30">
        Unable to load live pulse ({error}). Click refresh or verify your API deployment.
      </div>
    );
  }

  if (!pulse) return <div className="text-sm text-slate-400">Connecting to live pulse...</div>;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-emerald-400 font-medium">
            <Radio className="w-3.5 h-3.5 animate-pulse" />
            Live Pulse · Auto-updates every {pulse.intervalSec}s (next in {countdown}s)
          </div>
          <h1 className="font-display text-2xl md:text-3xl font-bold tracking-tight mt-1">
            Multi-Account Live Command Center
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

      <section className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="p-[1px] rounded-[18px] bg-gradient-to-br from-[#7c6df6]/55 via-[#38bdf8]/40 to-[#fb7185]/45">
          <div className="rounded-[17px] bg-[#0b0e16] p-5 h-full">
            <div className="text-xs uppercase tracking-wider text-slate-400">Live Views (48h)</div>
            <div className="font-mono-num text-3xl font-bold mt-2 text-gradient-aurora">
              {fmtCompact(pulse.totalLiveViews48h)}
            </div>
            <div className="text-xs text-emerald-400 mt-1.5 inline-flex items-center gap-1 font-mono-num">
              <TrendingUp className="w-3.5 h-3.5" />+{pulse.deltaSinceLastSync} in last {pulse.intervalSec}s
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
              <div className="text-xs text-slate-400 mt-1.5 font-mono-num">+{stat.delta} last sync</div>
            </div>
          );
        })}
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="studio-card p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display font-semibold text-sm">Live View Velocity (Last 60 Minutes)</h2>
            <span className="text-xs text-slate-400 font-mono-num">
              Updated {new Date(pulse.syncedAt).toLocaleTimeString()}
            </span>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={pulse.buckets60m}>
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
          <h2 className="font-display font-semibold text-sm mb-4">Live — Where Views Come From</h2>
          <div className="space-y-3.5 max-h-64 overflow-y-auto pr-1">
            {pulse.liveSources.slice(0, 8).map((src) => (
              <div key={src.key}>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-slate-200 truncate">{src.label}</span>
                  <span className="font-mono-num text-slate-400">
                    {src.sharePct}% <span className="text-emerald-400">(+{src.liveDelta})</span>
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
        </div>
      </section>

      <section className="studio-card p-5">
        <h2 className="font-display font-semibold text-sm mb-4">Connected Channels & Live Velocity</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {pulse.activeAccounts.map((acc) => (
            <div key={acc.id} className="rounded-xl border border-white/10 bg-[#090c12] p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span
                  className="text-xs font-medium px-2 py-0.5 rounded-full"
                  style={{ color: PLATFORM_META[acc.platform].color, background: PLATFORM_META[acc.platform].bg }}
                >
                  {PLATFORM_META[acc.platform].label}
                </span>
                <span className="text-[11px] uppercase text-slate-400">{acc.status}</span>
              </div>
              <div className="font-semibold text-sm">{acc.displayName}</div>
              <div className="text-xs text-slate-400">{acc.handle}</div>
              <div className="pt-2 border-t border-white/10 flex justify-between text-xs font-mono-num">
                <span>{fmtCompact(acc.followers)} followers</span>
                <span className="text-emerald-400">{acc.liveViewsPerMin}/min</span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
