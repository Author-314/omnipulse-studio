"use client";

import { useEffect, useState } from "react";
import { Pause, Play, Plus, Trash2 } from "lucide-react";
import { PLATFORM_META, apiFetch, fmtCompact, type Platform } from "@/lib/api";

interface SocialAccount {
  id: string;
  platform: Platform;
  handle: string;
  displayName: string;
  externalId: string;
  status: "live" | "demo" | "paused";
  followers: number;
  totalViews: number;
  viewsLast48h: number;
  liveViewsPerMin: number;
  engagementRatePct: number;
}

export default function AccountsPage() {
  const [accounts, setAccounts] = useState<SocialAccount[]>([]);
  const [platform, setPlatform] = useState<Platform>("youtube");
  const [handle, setHandle] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [externalId, setExternalId] = useState("");
  const [followers, setFollowers] = useState("10000");

  const load = async () => {
    const res = await apiFetch<{ accounts: SocialAccount[] }>("/api/accounts");
    setAccounts(res.accounts);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch("/api/accounts", {
      method: "POST",
      body: JSON.stringify({ platform, handle, displayName, externalId, followers: Number(followers) || 0 }),
    });
    setHandle("");
    setDisplayName("");
    setExternalId("");
    await load();
  };

  return (
    <div className="space-y-6">
      <header>
        <div className="text-xs uppercase tracking-widest text-rose-400 font-medium">Account Directory</div>
        <h1 className="text-2xl font-semibold tracking-tight mt-1">Manage Connected Channels & Pages</h1>
      </header>

      <form onSubmit={handleAdd} className="studio-card p-5 grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
        <select value={platform} onChange={(e) => setPlatform(e.target.value as Platform)} className="bg-[#111] border border-white/15 rounded-lg px-3 py-2 text-sm">
          <option value="youtube">YouTube</option>
          <option value="instagram">Instagram</option>
          <option value="facebook">Facebook</option>
        </select>
        <input required placeholder="@handle" value={handle} onChange={(e) => setHandle(e.target.value)} className="bg-[#111] border border-white/15 rounded-lg px-3 py-2 text-sm" />
        <input required placeholder="Channel / Page Name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="bg-[#111] border border-white/15 rounded-lg px-3 py-2 text-sm" />
        <input required placeholder="Channel / IG / FB ID" value={externalId} onChange={(e) => setExternalId(e.target.value)} className="bg-[#111] border border-white/15 rounded-lg px-3 py-2 text-sm" />
        <input type="number" min={0} placeholder="Followers" value={followers} onChange={(e) => setFollowers(e.target.value)} className="bg-[#111] border border-white/15 rounded-lg px-3 py-2 text-sm" />
        <button type="submit" className="inline-flex items-center justify-center gap-1.5 bg-white text-black font-medium py-2 px-3 rounded-lg text-sm hover:bg-neutral-200">
          <Plus className="w-4 h-4" /> Connect
        </button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {accounts.map((acc) => (
          <div key={acc.id} className="studio-card p-5 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs font-medium px-2 py-0.5 rounded-full" style={{ color: PLATFORM_META[acc.platform].color, background: PLATFORM_META[acc.platform].bg }}>
                  {PLATFORM_META[acc.platform].label}
                </span>
                <h2 className="text-lg font-semibold mt-2">{acc.displayName}</h2>
                <div className="text-xs text-neutral-400">{acc.handle} · ID: {acc.externalId}</div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={async () => {
                    await apiFetch(`/api/accounts/${acc.id}`, {
                      method: "PATCH",
                      body: JSON.stringify({ status: acc.status === "paused" ? "demo" : "paused" }),
                    });
                    await load();
                  }}
                  className="p-2 rounded-lg border border-white/15 hover:bg-white/10"
                  title={acc.status === "paused" ? "Resume Sync" : "Pause Sync"}
                >
                  {acc.status === "paused" ? <Play className="w-4 h-4 text-emerald-400" /> : <Pause className="w-4 h-4" />}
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

            <div className="grid grid-cols-4 gap-2 pt-3 border-t border-white/10 text-xs tabular-nums">
              <div><div className="text-white font-semibold">{fmtCompact(acc.followers)}</div><span className="text-neutral-400">Followers</span></div>
              <div><div className="text-white font-semibold">{fmtCompact(acc.totalViews)}</div><span className="text-neutral-400">Total Views</span></div>
              <div><div className="text-emerald-400 font-semibold">{acc.liveViewsPerMin}/min</div><span className="text-neutral-400">Live Rate</span></div>
              <div><div className="text-white font-semibold">{acc.engagementRatePct}%</div><span className="text-neutral-400">Engage</span></div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
