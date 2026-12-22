"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Pause, Play, Plus, RefreshCw, ShieldCheck, Trash2, Youtube } from "lucide-react";
import { API_BASE, PLATFORM_META, apiFetch, fmtCompact, type Platform } from "@/lib/api";

interface SocialAccount {
  id: string;
  platform: Platform;
  handle: string;
  displayName: string;
  externalId: string;
  avatarUrl?: string;
  status: "live" | "paused";
  followers: number;
  totalViews: number;
  videoCount?: number;
  viewsLast48h: number;
  liveViewsPerMin: number;
  engagementRatePct: number;
  permissions?: string[];
}

export default function AccountsPage() {
  const [accounts, setAccounts] = useState<SocialAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [platform, setPlatform] = useState<Platform>("youtube");
  const [handle, setHandle] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [externalId, setExternalId] = useState("");
  const [followers, setFollowers] = useState("0");
  const [error, setError] = useState("");
  const [ytNotice, setYtNotice] = useState("");

  const load = async () => {
    try {
      const res = await apiFetch<{ accounts: SocialAccount[]; youtubeSyncError?: string }>("/api/accounts");
      setAccounts(res.accounts);
      setYtNotice(res.youtubeSyncError || "");
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load accounts");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await apiFetch<{ youtubeSyncError?: string }>("/api/live/sync", { method: "POST" });
      if (res.youtubeSyncError) setYtNotice(res.youtubeSyncError);
      await load();
    } finally {
      setSyncing(false);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      await apiFetch("/api/accounts", {
        method: "POST",
        body: JSON.stringify({
          platform,
          handle,
          displayName,
          externalId,
          followers: Number(followers) || 0,
        }),
      });
      setHandle("");
      setDisplayName("");
      setExternalId("");
      setFollowers("0");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to connect account");
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs uppercase tracking-widest text-rose-400 font-medium">
            Account Directory
          </div>
          <h1 className="font-display text-2xl md:text-3xl font-bold tracking-tight mt-1">
            Manage Connected Channels & Pages
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href={`${API_BASE}/api/auth/google`}
            className="btn-aurora inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold"
          >
            <Youtube className="w-4 h-4" />
            Connect YouTube (Full Access)
          </a>
          <button
            type="button"
            onClick={handleSync}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-white/[0.05] border border-white/15 hover:bg-white/[0.1] transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
            Refresh Real Stats
          </button>
        </div>
      </header>

      <div className="rounded-xl bg-white/[0.03] border border-white/10 px-4 py-3 text-xs text-slate-300 flex items-center gap-2.5">
        <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
        <span>
          Connecting YouTube via Google OAuth requests full channel permissions (upload, edit,
          delete videos, and YouTube Analytics) and syncs only your real channel data.
        </span>
      </div>

      {ytNotice && (
        <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 text-xs text-amber-200 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <span>
            <strong>YouTube Sync Status:</strong> {ytNotice}
          </span>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-300">
          {error}
        </div>
      )}

      <form onSubmit={handleAdd} className="studio-card p-5 grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
        <select
          value={platform}
          onChange={(e) => setPlatform(e.target.value as Platform)}
          className="bg-[#090c12] border border-white/15 rounded-lg px-3 py-2 text-sm"
        >
          <option value="youtube">YouTube</option>
          <option value="instagram">Instagram</option>
          <option value="facebook">Facebook</option>
        </select>
        <input
          required
          placeholder="@handle"
          value={handle}
          onChange={(e) => setHandle(e.target.value)}
          className="bg-[#090c12] border border-white/15 rounded-lg px-3 py-2 text-sm"
        />
        <input
          required
          placeholder="Channel / Page Name"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          className="bg-[#090c12] border border-white/15 rounded-lg px-3 py-2 text-sm"
        />
        <input
          required
          placeholder="Channel / IG / FB ID"
          value={externalId}
          onChange={(e) => setExternalId(e.target.value)}
          className="bg-[#090c12] border border-white/15 rounded-lg px-3 py-2 text-sm"
        />
        <input
          type="number"
          min={0}
          placeholder="Followers"
          value={followers}
          onChange={(e) => setFollowers(e.target.value)}
          className="bg-[#090c12] border border-white/15 rounded-lg px-3 py-2 text-sm"
        />
        <button
          type="submit"
          className="btn-aurora inline-flex items-center justify-center gap-1.5 font-semibold py-2 px-3 rounded-lg text-sm"
        >
          <Plus className="w-4 h-4" /> Add Manual
        </button>
      </form>

      {loading ? (
        <div className="text-sm text-slate-400">Loading your connected accounts...</div>
      ) : accounts.length === 0 ? (
        <div className="studio-card p-10 text-center space-y-3">
          <div className="font-display text-lg font-semibold">No connected accounts yet</div>
          <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
            Click <strong>Connect YouTube (Full Access)</strong> above to sign in with Google and
            automatically import your real YouTube channel, or add an account manually above.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {accounts.map((acc) => (
            <div key={acc.id} className="studio-card p-5 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  {acc.avatarUrl ? (
                    <img
                      src={acc.avatarUrl}
                      alt={acc.displayName}
                      referrerPolicy="no-referrer"
                      className="h-11 w-11 rounded-full object-cover ring-1 ring-white/15 shrink-0 mt-0.5"
                    />
                  ) : (
                    <div className="h-11 w-11 rounded-full bg-gradient-to-br from-[#7c6df6] to-[#38bdf8] flex items-center justify-center font-bold text-sm text-white shrink-0 mt-0.5">
                      {acc.displayName.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="text-xs font-medium px-2 py-0.5 rounded-full"
                        style={{
                          color: PLATFORM_META[acc.platform].color,
                          background: PLATFORM_META[acc.platform].bg,
                        }}
                      >
                        {PLATFORM_META[acc.platform].label}
                      </span>
                      {acc.permissions && acc.permissions.length > 0 && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 font-medium">
                          Upload · Edit · Delete · Analytics
                        </span>
                      )}
                    </div>
                    <h2 className="text-lg font-semibold mt-1.5 truncate">{acc.displayName}</h2>
                    <div className="text-xs text-slate-400 truncate">
                      {acc.handle} · ID: {acc.externalId}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={async () => {
                      await apiFetch(`/api/accounts/${acc.id}`, {
                        method: "PATCH",
                        body: JSON.stringify({ status: acc.status === "paused" ? "live" : "paused" }),
                      });
                      await load();
                    }}
                    className="p-2 rounded-lg border border-white/15 hover:bg-white/10"
                    title={acc.status === "paused" ? "Resume Sync" : "Pause Sync"}
                  >
                    {acc.status === "paused" ? (
                      <Play className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <Pause className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    onClick={async () => {
                      await apiFetch(`/api/accounts/${acc.id}`, { method: "DELETE" });
                      await load();
                    }}
                    className="p-2 rounded-lg border border-white/15 text-rose-400 hover:bg-rose-500/10"
                    title="Remove Account"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2 pt-3 border-t border-white/10 text-xs font-mono-num">
                <div>
                  <div className="text-white font-semibold">{fmtCompact(acc.followers)}</div>
                  <span className="text-slate-400">Subscribers</span>
                </div>
                <div>
                  <div className="text-white font-semibold">{fmtCompact(acc.totalViews)}</div>
                  <span className="text-slate-400">Total Views</span>
                </div>
                <div>
                  <div className="text-white font-semibold">{fmtCompact(acc.videoCount ?? 0)}</div>
                  <span className="text-slate-400">Videos</span>
                </div>
                <div>
                  <div className="text-emerald-400 font-semibold">{fmtCompact(acc.viewsLast48h)}</div>
                  <span className="text-slate-400">Latest 48h</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
