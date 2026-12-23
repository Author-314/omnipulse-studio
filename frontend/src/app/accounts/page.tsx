"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Facebook,
  Instagram,
  Pause,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
  Youtube,
} from "lucide-react";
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

interface HealthStatus {
  googleConfigured?: boolean;
  metaConfigured?: boolean;
  instagramConfigured?: boolean;
}

export default function AccountsPage() {
  const [accounts, setAccounts] = useState<SocialAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");
  const [oauthError, setOauthError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [ytNotice, setYtNotice] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [modalNotice, setModalNotice] = useState("");
  const [health, setHealth] = useState<HealthStatus>({
    googleConfigured: true,
    metaConfigured: false,
  });

  const load = async () => {
    try {
      const [accRes, healthRes] = await Promise.all([
        apiFetch<{ accounts: SocialAccount[]; youtubeSyncError?: string }>("/api/accounts"),
        apiFetch<HealthStatus>("/api/health").catch(() => ({
          googleConfigured: true,
          metaConfigured: false,
        })),
      ]);
      setAccounts(accRes.accounts);
      setYtNotice(accRes.youtubeSyncError || "");
      setHealth(healthRes);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load accounts");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const errParam = params.get("error");
      const connectedParam = params.get("connected");
      if (errParam) setOauthError(errParam);
      if (connectedParam) {
        const label =
          connectedParam === "youtube"
            ? "YouTube"
            : connectedParam === "instagram"
              ? "Instagram"
              : connectedParam === "facebook"
                ? "Facebook"
                : connectedParam;
        setSuccessMsg(`${label} account connected and synced.`);
      }
      if (errParam || connectedParam) {
        window.history.replaceState({}, "", "/accounts");
      }
    }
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

  const handleChoosePlatform = (platform: Platform) => {
    setModalNotice("");
    if (platform === "youtube") {
      window.location.href = `${API_BASE}/api/auth/google`;
      return;
    }
    if (platform === "instagram") {
      if (!health.instagramConfigured) {
        setModalNotice(
          "Add INSTAGRAM_APP_ID and INSTAGRAM_APP_SECRET (from Meta Dashboard → Instagram → API setup with Instagram login) in Vercel to enable direct Instagram login."
        );
        return;
      }
      window.location.href = `${API_BASE}/api/auth/instagram`;
      return;
    }
    if (!health.metaConfigured) {
      setModalNotice(
        "Add META_APP_ID and META_APP_SECRET in Vercel Environment Variables to enable Facebook login."
      );
      return;
    }
    window.location.href = `${API_BASE}/api/auth/meta?platform=facebook`;
  };

  const platformChoices: Array<{
    id: Platform;
    name: string;
    subtitle: string;
    perms: string;
    ready: boolean;
    icon: typeof Youtube;
    accent: string;
    bg: string;
  }> = [
    {
      id: "youtube",
      name: "YouTube",
      subtitle: "Sign in with Google to connect your YouTube channel",
      perms: "Upload · Edit · Delete · Live Stats · Analytics",
      ready: health.googleConfigured !== false,
      icon: Youtube,
      accent: "text-rose-400",
      bg: "bg-rose-500/15 border-rose-500/30",
    },
    {
      id: "instagram",
      name: "Instagram",
      subtitle: "Sign in directly with Instagram (no Facebook Page needed)",
      perms: "Reels · Posts · Insights · Publishing",
      ready: Boolean(health.instagramConfigured),
      icon: Instagram,
      accent: "text-fuchsia-400",
      bg: "bg-fuchsia-500/15 border-fuchsia-500/30",
    },
    {
      id: "facebook",
      name: "Facebook",
      subtitle: "Sign in with Meta to connect your Facebook Pages",
      perms: "Pages · Video & Post Publishing · Insights",
      ready: Boolean(health.metaConfigured),
      icon: Facebook,
      accent: "text-sky-400",
      bg: "bg-sky-500/15 border-sky-500/30",
    },
  ];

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
          <button
            type="button"
            onClick={() => {
              setModalNotice("");
              setPickerOpen(true);
            }}
            className="btn-aurora inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold"
          >
            <Plus className="w-4 h-4" />
            Add New Account
          </button>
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
          Accounts connect via official OAuth (Google for YouTube, Meta for Instagram & Facebook)
          and sync only your real channel or page data.
        </span>
      </div>

      {successMsg && (
        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-4 py-3 text-xs text-emerald-200 flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {ytNotice && (
        <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 text-xs text-amber-200 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <span>
            <strong>Sync Status:</strong> {ytNotice}
          </span>
        </div>
      )}

      {(oauthError || error) && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-200 flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{oauthError || error}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setOauthError("");
              setError("");
            }}
            className="text-rose-300 hover:text-white shrink-0"
            aria-label="Dismiss error"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="text-sm text-slate-400">Loading your connected accounts...</div>
      ) : accounts.length === 0 ? (
        <div className="studio-card p-10 text-center space-y-4">
          <div className="font-display text-lg font-semibold">No connected accounts yet</div>
          <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
            Click <strong>Add New Account</strong> to choose YouTube, Instagram, or Facebook and
            sign in with your official account.
          </p>
          <div>
            <button
              type="button"
              onClick={() => {
                setModalNotice("");
                setPickerOpen(true);
              }}
              className="btn-aurora inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold"
            >
              <Plus className="w-4 h-4" />
              Add New Account
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {accounts.map((acc) => (
            <div key={acc.id} className="studio-card p-5 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  {acc.avatarUrl && (
                    <img
                      src={acc.avatarUrl}
                      alt={acc.displayName}
                      className="w-10 h-10 rounded-full object-cover border border-white/15 shrink-0"
                    />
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
                          {acc.platform === "youtube"
                            ? "Upload · Edit · Delete · Analytics"
                            : "Insights · Publish"}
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
                  <span className="text-slate-400">
                    {acc.platform === "youtube" ? "Subscribers" : "Followers"}
                  </span>
                </div>
                <div>
                  <div className="text-white font-semibold">{fmtCompact(acc.totalViews)}</div>
                  <span className="text-slate-400">Total Views</span>
                </div>
                <div>
                  <div className="text-white font-semibold">{fmtCompact(acc.videoCount ?? 0)}</div>
                  <span className="text-slate-400">
                    {acc.platform === "youtube" ? "Videos" : "Posts"}
                  </span>
                </div>
                <div>
                  <div className="text-emerald-400 font-semibold">{acc.liveViewsPerMin}/min</div>
                  <span className="text-slate-400">Live Rate</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {pickerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setPickerOpen(false)}
        >
          <div
            className="studio-card w-full max-w-lg p-6 space-y-5 border border-white/15 bg-[#0c1018]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-[11px] uppercase tracking-widest text-rose-400 font-medium">
                  Connect Platform
                </div>
                <h2 className="font-display text-xl font-bold mt-1">Add New Account</h2>
                <p className="text-xs text-slate-400 mt-1">
                  Pick a platform below and you&apos;ll be redirected to its official login page.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="p-1.5 rounded-lg border border-white/10 hover:bg-white/10 text-slate-300"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalNotice && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-3.5 py-2.5 text-xs text-amber-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>{modalNotice}</span>
              </div>
            )}

            <div className="space-y-2.5">
              {platformChoices.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleChoosePlatform(item.id)}
                    className="w-full text-left rounded-xl p-4 bg-white/[0.03] hover:bg-white/[0.07] border border-white/10 hover:border-white/25 transition flex items-center justify-between gap-3 group"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${item.bg}`}
                      >
                        <Icon className={`w-5 h-5 ${item.accent}`} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-white">{item.name}</span>
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                              item.ready
                                ? "bg-emerald-500/15 text-emerald-300"
                                : "bg-amber-500/15 text-amber-300"
                            }`}
                          >
                            {item.ready ? "Ready" : item.id === "instagram" ? "Needs IG Key" : "Needs Meta Key"}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 truncate mt-0.5">{item.subtitle}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{item.perms}</div>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-white group-hover:translate-x-0.5 transition shrink-0" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
