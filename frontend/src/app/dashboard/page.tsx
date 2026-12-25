"use client";
import { StudioImage } from "@/components/StudioImage";

import Link from "next/link";
import { PlatformIcon } from "@/components/PlatformIcon";
import { useEffect, useState } from "react";
import { AlertCircle, RefreshCw, TrendingUp } from "lucide-react";
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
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
  byPlatform: Record<
    Platform,
    { views48h: number; totalViews?: number; delta: number; accounts: number }
  >;
  buckets60m: {
    label: string;
    youtube: number;
    instagram: number;
    facebook: number;
    total: number;
  }[];
  dailyVelocity?: {
    label: string;
    youtube: number;
    instagram: number;
    facebook: number;
    total: number;
  }[];
  liveTracking?: {
    enabled: boolean;
    snapshotCount: number;
    trackingSince: string | null;
    lastSnapshotAt?: string | null;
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
  const [chartMode, setChartMode] = useState<"live60m" | "daily14d">(
    "daily14d",
  );
  const [liveDisplayViews, setLiveDisplayViews] = useState<number>(0);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const load = () =>
      apiFetch<LivePulseData>(
        `/api/live/pulse?accountId=${encodeURIComponent(accountId)}`,
      )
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
    const tick = () => {
      const rem = Math.max(
        0,
        Math.round((new Date(pulse.nextSyncAt).getTime() - Date.now()) / 1000),
      );
      setCountdown(rem);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [pulse]);

  const handleManualSync = async () => {
    setSyncing(true);
    try {
      const updated = await apiFetch<LivePulseData>("/api/live/sync", {
        method: "POST",
      });
      if (accountId === "all") setPulse(updated);
      else
        setPulse(
          await apiFetch<LivePulseData>(
            `/api/live/pulse?accountId=${encodeURIComponent(accountId)}`,
          ),
        );
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  };

  if (error) {
    return (
      <div className="studio-card p-6 text-sm text-rose-800 border-rose-500/30">
        Unable to load dashboard ({error}). Refresh or check your API
        deployment.
      </div>
    );
  }

  if (!pulse) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-56 rounded-md bg-[var(--ui-paper)] animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="studio-card h-28 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const hasDaily = Boolean(
    pulse.dailyVelocity && pulse.dailyVelocity.length > 0,
  );
  const chartSeries =
    chartMode === "live60m" || !hasDaily
      ? pulse.buckets60m
      : pulse.dailyVelocity || pulse.buckets60m;
  const chartTitle =
    chartMode === "live60m" || !hasDaily
      ? "Live view velocity (last 60m)"
      : "YouTube daily views";
  const lt = pulse.liveTracking;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--ui-ink)]">
            Dashboard
          </h1>
          <span className="inline-flex items-center gap-1.5 text-xs font-mono-num px-2.5 py-1 rounded-full bg-[var(--ui-paper)] border border-[var(--ui-border)] text-[var(--ui-muted)]">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--ui-good)]" />
            Sync in {countdown}s
          </span>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            className="bg-[var(--ui-paper)] border border-[var(--ui-border)] hover:border-[var(--ui-outline)] rounded-md px-3 py-2 text-xs text-[var(--ui-ink)] transition-colors"
          >
            <option value="all">
              All accounts ({pulse.activeAccounts.length})
            </option>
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
            <RefreshCw
              className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`}
            />
            Sync now
          </button>
        </div>
      </header>

      {pulse.youtubeSyncError && (
        <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 px-4 py-3 text-xs text-amber-800 flex flex-wrap items-start justify-between gap-2.5 leading-relaxed">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>{pulse.youtubeSyncError}</span>
          </div>
          {(pulse.youtubeSyncError.toLowerCase().includes("instagram") ||
            pulse.youtubeSyncError.includes("#10")) && (
            <Link
              href="/accounts"
              className="shrink-0 text-xs font-medium text-[var(--ui-ink)] underline underline-offset-4 hover:text-amber-800"
            >
              Reconnect on Accounts
            </Link>
          )}
        </div>
      )}

      <p className="sub">
        Recent views reflect available snapshots over the last 48 hours. Gaps in
        tracking can reduce coverage.
      </p>
      <section className="view-strip" aria-label="View totals by platform">
        <div className="view-total">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-[var(--ui-muted)]">
              Tracked views
            </span>
            {lt?.enabled && (
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--ui-paper)] border border-[var(--ui-border)] text-[var(--ui-muted)] font-mono-num">
                {lt.snapshotCount} snaps
              </span>
            )}
          </div>
          <div className="font-mono-num text-2xl md:text-3xl font-semibold mt-2 text-[var(--ui-ink)]">
            {Math.floor(liveDisplayViews).toLocaleString("en-US")}
          </div>
          <div className="text-xs text-[var(--ui-good)] mt-1.5 inline-flex items-center gap-1.5 font-mono-num">
            <TrendingUp className="w-3.5 h-3.5 shrink-0" />
            {lt && lt.viewsPerMin > 0
              ? `+${lt.viewsPerMin}/min · ${fmtCompact(pulse.totalLiveViews48h)} (48h)`
              : `${fmtCompact(pulse.totalLiveViews48h)} in 48h`}
          </div>
        </div>

        {(["youtube", "instagram", "facebook"] as Platform[]).map((p) => {
          const stat = pulse.byPlatform[p];
          const showTotalPrimary =
            p === "instagram" &&
            stat.views48h === 0 &&
            (stat.totalViews ?? 0) > 0;
          return (
            <div key={p} className="view-platform">
              <div className="flex items-center justify-between">
                <span className="post-destination">
                  <PlatformIcon id={p} />
                  {PLATFORM_META[p].label}
                </span>
                <span
                  className="text-[11px] px-2 py-0.5 rounded-full font-medium"
                  style={{
                    color: "#343f59",
                    background: PLATFORM_META[p].bg,
                  }}
                >
                  {stat.accounts}
                </span>
              </div>
              <div className="font-mono-num text-2xl font-semibold mt-2 text-[var(--ui-ink)]">
                {fmtCompact(
                  showTotalPrimary ? (stat.totalViews ?? 0) : stat.views48h,
                )}
              </div>
              <div className="text-xs text-[var(--ui-subtle)] mt-1.5 font-mono-num">
                {showTotalPrimary
                  ? "recent media views"
                  : `48h · ${fmtCompact(stat.totalViews ?? 0)} lifetime`}
              </div>
            </div>
          );
        })}
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="studio-card p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="font-medium text-sm text-[var(--ui-ink)]">
              {chartTitle}
            </h2>
            <div className="flex items-center gap-2.5">
              <div className="inline-flex rounded-full bg-[var(--ui-bg)] p-0.5 border border-[var(--ui-border)] text-xs">
                <button
                  type="button"
                  onClick={() => setChartMode("live60m")}
                  className={`px-3 py-1 rounded-full transition-colors ${
                    chartMode === "live60m"
                      ? "bg-[var(--ui-selected)] text-[var(--ui-ink)] font-medium"
                      : "text-[var(--ui-muted)] hover:text-[var(--ui-ink)]"
                  }`}
                >
                  Live 60m
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode("daily14d")}
                  className={`px-3 py-1 rounded-full transition-colors ${
                    chartMode === "daily14d"
                      ? "bg-[var(--ui-selected)] text-[var(--ui-ink)] font-medium"
                      : "text-[var(--ui-muted)] hover:text-[var(--ui-ink)]"
                  }`}
                >
                  14 days
                </button>
              </div>
              <span className="text-xs text-[var(--ui-subtle)] font-mono-num">
                {new Date(pulse.syncedAt).toLocaleTimeString()}
              </span>
            </div>
          </div>
          {chartMode === "live60m" &&
          chartSeries.every((b) => b.total === 0) ? (
            <div className="h-64 rounded-lg border border-[var(--ui-border)] bg-[var(--ui-bg)] flex flex-col items-center justify-center text-center px-6 gap-2.5">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono-num px-2.5 py-1 rounded-full bg-[var(--ui-paper)] border border-[var(--ui-border)] text-[var(--ui-strong)]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#f59e0b]" />
                Collecting live ticks · {lt?.snapshotCount ?? 0} snaps
                {lt?.lastSnapshotAt
                  ? ` · last ${new Date(lt.lastSnapshotAt).toLocaleTimeString()}`
                  : ""}
              </span>
              <p className="text-xs text-[var(--ui-muted)] max-w-md">
                No view delta recorded in the last 60 minutes yet. Keep this tab
                open or ping{" "}
                <code className="text-[var(--ui-ink)]">/api/cron/snapshot</code>{" "}
                every 5m for always-on velocity.
              </p>
              <div className="flex items-center gap-2 mt-1">
                <button
                  type="button"
                  onClick={handleManualSync}
                  disabled={syncing}
                  className="btn-primary text-xs px-3 py-1.5 disabled:opacity-50"
                >
                  Sync now
                </button>
                {hasDaily && (
                  <button
                    type="button"
                    onClick={() => setChartMode("daily14d")}
                    className="btn-secondary text-xs px-3 py-1.5"
                  >
                    View 14 days
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartSeries}>
                  <XAxis
                    dataKey="label"
                    stroke="var(--ui-subtle)"
                    fontSize={11}
                    tickLine={false}
                    axisLine={{ stroke: "var(--ui-border)" }}
                  />
                  <YAxis
                    stroke="var(--ui-subtle)"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "var(--ui-selected)",
                      border: "1px solid var(--ui-outline)",
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="youtube"
                    stackId="1"
                    stroke="var(--ui-ink)"
                    strokeWidth={1.75}
                    fill="var(--ui-ink)"
                    fillOpacity={0.08}
                  />
                  <Area
                    type="monotone"
                    dataKey="instagram"
                    stackId="1"
                    stroke="#f59e0b"
                    strokeWidth={1.75}
                    fill="#f59e0b"
                    fillOpacity={0.1}
                  />
                  <Area
                    type="monotone"
                    dataKey="facebook"
                    stackId="1"
                    stroke="#38bdf8"
                    strokeWidth={1.75}
                    fill="#38bdf8"
                    fillOpacity={0.1}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="studio-card p-5">
          <h2 className="font-medium text-sm text-[var(--ui-ink)] mb-4">
            YouTube traffic (28 days)
          </h2>
          {pulse.liveSources.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-xs text-[var(--ui-subtle)] text-center px-4">
              No traffic source data yet. Click Sync now after connecting a
              channel.
            </div>
          ) : (
            <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
              {pulse.liveSources.slice(0, 8).map((src) => (
                <div key={src.key}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-[var(--ui-strong)] truncate">
                      {src.label}
                    </span>
                    <span className="font-mono-num text-[var(--ui-muted)]">
                      {src.sharePct}%{" "}
                      <span className="text-[var(--ui-subtle)]">
                        ({fmtCompact(src.views)})
                      </span>
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[var(--ui-selected)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--ui-ink)]"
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
          <h2 className="font-medium text-sm text-[var(--ui-ink)]">
            Connected channels
          </h2>
          <Link
            href="/accounts"
            className="text-xs text-[var(--ui-muted)] hover:text-[var(--ui-ink)] underline underline-offset-4 transition-colors"
          >
            Manage accounts
          </Link>
        </div>
        {pulse.activeAccounts.length === 0 ? (
          <div className="rounded-lg border border-[var(--ui-border)] bg-[var(--ui-selected)] p-6 text-center space-y-2">
            <div className="text-sm font-medium text-[var(--ui-ink)]">
              No connected channels yet
            </div>
            <p className="text-xs text-[var(--ui-muted)]">
              Connect YouTube, Instagram, or Facebook on Accounts to populate
              this dashboard.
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
              <div
                key={acc.id}
                className="rounded-lg border border-[var(--ui-border)] bg-[var(--ui-selected)] p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span
                    className="text-[11px] font-medium px-2 py-0.5 rounded-full"
                    style={{
                      color: PLATFORM_META[acc.platform].color,
                      background: PLATFORM_META[acc.platform].bg,
                    }}
                  >
                    {PLATFORM_META[acc.platform].label}
                  </span>
                  <span className="text-[11px] text-[var(--ui-subtle)]">
                    {acc.status}
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  {acc.avatarUrl ? (
                    <StudioImage
                      width={32}
                      height={32}
                      src={acc.avatarUrl}
                      alt={acc.displayName}
                      className="h-8 w-8 rounded-full object-cover border border-[var(--ui-border)] shrink-0"
                    />
                  ) : (
                    <div className="h-8 w-8 rounded-full bg-[var(--ui-paper)] border border-[var(--ui-outline)] flex items-center justify-center font-medium text-xs text-[var(--ui-strong)] shrink-0">
                      {acc.displayName.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="font-medium text-sm text-[var(--ui-ink)] truncate">
                      {acc.displayName}
                    </div>
                    <div className="text-xs text-[var(--ui-muted)] truncate">
                      {acc.handle}
                    </div>
                  </div>
                </div>
                <div className="pt-2.5 border-t border-[var(--ui-border)] flex justify-between text-xs font-mono-num">
                  <span className="text-[var(--ui-strong)]">
                    {fmtCompact(acc.followers)}
                  </span>
                  <span className="text-[var(--ui-good)]">
                    {acc.platform === "instagram" &&
                    acc.viewsLast48h === 0 &&
                    (acc.totalViews ?? 0) > 0
                      ? `${fmtCompact(acc.totalViews ?? 0)} total`
                      : `${fmtCompact(acc.viewsLast48h)} (48h)`}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
