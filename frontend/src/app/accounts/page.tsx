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
    if (!health.metaConfigured) {
      setModalNotice("Add META_APP_ID and META_APP_SECRET in Vercel Environment Variables first.");
      return;
    }
    window.location.href = `${API_BASE}/api/auth/meta?platform=${platform}`;
  };

  const platformChoices: Array<{
    id: Platform;
    name: string;
    subtitle: string;
    perms: string;
    ready: boolean;
    icon: typeof Youtube;
    accent: string;
  }> = [
    {
      id: "youtube",
      name: "YouTube",
      subtitle: "Connect your YouTube channel via Google OAuth",
      perms: "Upload, edit, delete, live stats, analytics",
      ready: health.googleConfigured !== false,
      icon: Youtube,
      accent: "text-[#e5484d]",
    },
    {
      id: "instagram",
      name: "Instagram",
      subtitle: "Connect via Meta Unified Login (no Facebook Page required)",
      perms: "Reels, posts, insights, publishing",
      ready: Boolean(health.metaConfigured),
      icon: Instagram,
      accent: "text-[#e57a3a]",
    },
    {
      id: "facebook",
      name: "Facebook",
      subtitle: "Connect your Facebook Pages via Meta",
      perms: "Pages, video publishing, insights",
      ready: Boolean(health.metaConfigured),
      icon: Facebook,
      accent: "text-[#3b82f6]",
    },
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#f7f8f8]">
            Connected accounts
          </h1>
          <p className="text-sm text-[#8a8f98] mt-1">
            Official OAuth connections syncing real channel and page metrics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setModalNotice("");
              setPickerOpen(true);
            }}
            className="btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            Add account
          </button>
          <button
            type="button"
            onClick={handleSync}
            disabled={syncing}
            className="btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
            Refresh stats
          </button>
        </div>
      </header>

      {successMsg && (
        <div className="rounded-lg bg-[#27a644]/10 border border-[#27a644]/30 px-4 py-3 text-xs text-[#d0d6e0] flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-[#27a644] shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {ytNotice && (
        <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 px-4 py-3 text-xs text-amber-200 flex items-start gap-2.5 leading-relaxed">
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <span>
            <strong className="font-medium text-amber-100">Sync notice:</strong> {ytNotice}
          </span>
        </div>
      )}

      {(oauthError || error) && (
        <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-200 flex items-start justify-between gap-2.5">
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
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[0, 1].map((i) => (
            <div key={i} className="studio-card p-5 h-44 animate-pulse bg-[#0f1011]" />
          ))}
        </div>
      ) : accounts.length === 0 ? (
        <div className="studio-card p-10 text-center space-y-3">
          <div className="text-base font-medium text-[#f7f8f8]">No connected accounts yet</div>
          <p className="text-xs text-[#8a8f98] max-w-md mx-auto leading-relaxed">
            Connect YouTube, Instagram, or Facebook via official OAuth to pull live channel views and insights.
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={() => {
                setModalNotice("");
                setPickerOpen(true);
              }}
              className="btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              Add account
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
                      className="w-10 h-10 rounded-full object-cover border border-[#23252a] shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="text-[11px] font-medium px-2 py-0.5 rounded-full"
                        style={{
                          color: PLATFORM_META[acc.platform].color,
                          background: PLATFORM_META[acc.platform].bg,
                        }}
                      >
                        {PLATFORM_META[acc.platform].label}
                      </span>
                      {acc.permissions && acc.permissions.length > 0 && (
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#18191a] border border-[#23252a] text-[#8a8f98]">
                          {acc.platform === "youtube" ? "Analytics + Publish" : "Insights + Publish"}
                        </span>
                      )}
                    </div>
                    <h2 className="text-base font-medium text-[#f7f8f8] mt-1.5 truncate">
                      {acc.displayName}
                    </h2>
                    <div className="text-xs text-[#8a8f98] truncate">
                      {acc.handle} · <span className="font-mono-num text-[#62666d]">{acc.externalId}</span>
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
                    className="p-2 rounded-md border border-[#23252a] bg-[#141516] hover:border-[#34343a] text-[#d0d6e0] transition-colors"
                    title={acc.status === "paused" ? "Resume sync" : "Pause sync"}
                  >
                    {acc.status === "paused" ? (
                      <Play className="w-3.5 h-3.5 text-[#27a644]" />
                    ) : (
                      <Pause className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    onClick={async () => {
                      await apiFetch(`/api/accounts/${acc.id}`, { method: "DELETE" });
                      await load();
                    }}
                    className="p-2 rounded-md border border-[#23252a] bg-[#141516] text-rose-400 hover:border-rose-500/40 hover:bg-rose-500/10 transition-colors"
                    title="Remove account"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-3 pt-3.5 border-t border-[#23252a] text-xs font-mono-num">
                <div>
                  <div className="text-[#f7f8f8] font-medium text-sm">{fmtCompact(acc.followers)}</div>
                  <span className="text-[#62666d]">
                    {acc.platform === "youtube" ? "Subscribers" : "Followers"}
                  </span>
                </div>
                <div>
                  <div className="text-[#f7f8f8] font-medium text-sm">{fmtCompact(acc.totalViews)}</div>
                  <span className="text-[#62666d]">Total views</span>
                </div>
                <div>
                  <div className="text-[#f7f8f8] font-medium text-sm">{fmtCompact(acc.videoCount ?? 0)}</div>
                  <span className="text-[#62666d]">
                    {acc.platform === "youtube" ? "Videos" : "Posts"}
                  </span>
                </div>
                <div>
                  <div className="text-[#27a644] font-medium text-sm">{acc.liveViewsPerMin}/min</div>
                  <span className="text-[#62666d]">Live rate</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center gap-2 text-xs text-[#62666d] pt-1">
        <ShieldCheck className="w-3.5 h-3.5 text-[#27a644] shrink-0" />
        <span>Tokens stay in signed HttpOnly cookies; no simulated or mock metrics are used.</span>
      </div>

      {pickerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPickerOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-xl p-5 space-y-4 border border-[#34343a] bg-[#0f1011]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-[#f7f8f8]">Add account</h2>
                <p className="text-xs text-[#8a8f98] mt-0.5">
                  Choose a platform to sign in with its official OAuth flow.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="p-1.5 rounded-md border border-[#23252a] hover:bg-[#141516] text-[#8a8f98] hover:text-[#f7f8f8]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalNotice && (
              <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 px-3 py-2.5 text-xs text-amber-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>{modalNotice}</span>
              </div>
            )}

            <div className="space-y-2">
              {platformChoices.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleChoosePlatform(item.id)}
                    className="w-full text-left rounded-lg p-3.5 bg-[#141516] hover:bg-[#18191a] border border-[#23252a] hover:border-[#34343a] transition-colors flex items-center justify-between gap-3 group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-md border border-[#23252a] bg-[#0f1011] flex items-center justify-center shrink-0">
                        <Icon className={`w-4 h-4 ${item.accent}`} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-sm text-[#f7f8f8]">{item.name}</span>
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
                              item.ready
                                ? "bg-[#27a644]/15 text-[#27a644]"
                                : "bg-amber-500/15 text-amber-300"
                            }`}
                          >
                            {item.ready ? "Ready" : "Needs key"}
                          </span>
                        </div>
                        <div className="text-xs text-[#8a8f98] truncate mt-0.5">{item.subtitle}</div>
                        <div className="text-[11px] text-[#62666d] mt-0.5">{item.perms}</div>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#62666d] group-hover:text-[#f7f8f8] transition-colors shrink-0" />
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
