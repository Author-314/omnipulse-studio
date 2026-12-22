"use client";

import { useEffect, useState } from "react";
import { CalendarPlus, Send, Trash2 } from "lucide-react";
import { PLATFORM_META, apiFetch, type ContentFormat, type Platform } from "@/lib/api";

interface Account {
  id: string;
  platform: Platform;
  handle: string;
  displayName: string;
}

interface ScheduleItem {
  id: string;
  title: string;
  caption: string;
  hashtags: string;
  format: ContentFormat;
  platforms: Platform[];
  scheduledAt: string;
  status: string;
}

export default function SchedulerPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [hashtags, setHashtags] = useState("#shorts #reels #creator");
  const [format, setFormat] = useState<ContentFormat>("short");
  const [mediaUrl, setMediaUrl] = useState("");
  const [selectedAccounts, setSelectedAccounts] = useState<string[]>([]);
  const [scheduledAt, setScheduledAt] = useState("");
  const [message, setMessage] = useState("");

  const refresh = async () => {
    const [aRes, sRes] = await Promise.all([
      apiFetch<{ accounts: Account[] }>("/api/accounts"),
      apiFetch<{ schedules: ScheduleItem[] }>("/api/schedules"),
    ]);
    setAccounts(aRes.accounts);
    setSchedules(sRes.schedules);
    if (selectedAccounts.length === 0 && aRes.accounts.length > 0) {
      setSelectedAccounts(aRes.accounts.slice(0, 2).map((a) => a.id));
    }
  };

  useEffect(() => {
    setScheduledAt(new Date(Date.now() + 3600_000).toISOString().slice(0, 16));
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleAccount = (id: string) => {
    setSelectedAccounts((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage("");
    try {
      await apiFetch("/api/schedules", {
        method: "POST",
        body: JSON.stringify({
          title,
          caption,
          hashtags,
          format,
          accountIds: selectedAccounts,
          mediaUrl,
          scheduledAt: new Date(scheduledAt).toISOString(),
          timezone: "Asia/Kolkata",
        }),
      });
      setTitle("");
      setCaption("");
      setMediaUrl("");
      setMessage("Scheduled across selected accounts.");
      await refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to schedule");
    }
  };

  return (
    <div className="space-y-6">
      <header>
        <div className="text-xs uppercase tracking-widest text-orange-400 font-medium">Unified Multi-Platform Queue</div>
        <h1 className="text-2xl font-semibold tracking-tight mt-1">Schedule Posts, Videos & Shorts</h1>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <form onSubmit={handleSubmit} className="studio-card p-5 lg:col-span-2 space-y-4">
          <div className="flex items-center gap-2 font-medium text-sm">
            <CalendarPlus className="w-4 h-4 text-orange-400" /> New Scheduled Drop
          </div>

          <input
            required
            placeholder="Title (e.g. Why GPUs Beat CPUs in 40s)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full bg-[#111] border border-white/15 rounded-lg px-3 py-2 text-sm"
          />

          <div className="grid grid-cols-3 gap-2">
            {(["short", "video", "post"] as ContentFormat[]).map((f) => (
              <button
                type="button"
                key={f}
                onClick={() => setFormat(f)}
                className={`py-2 rounded-lg text-xs uppercase font-medium border ${
                  format === f ? "bg-white text-black border-white" : "border-white/15 text-neutral-300"
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          <textarea
            rows={3}
            placeholder="Caption..."
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            className="w-full bg-[#111] border border-white/15 rounded-lg px-3 py-2 text-sm"
          />

          <input
            placeholder="Hashtags"
            value={hashtags}
            onChange={(e) => setHashtags(e.target.value)}
            className="w-full bg-[#111] border border-white/15 rounded-lg px-3 py-2 text-sm"
          />

          <input
            required
            placeholder="Public HTTPS Media URL"
            value={mediaUrl}
            onChange={(e) => setMediaUrl(e.target.value)}
            className="w-full bg-[#111] border border-white/15 rounded-lg px-3 py-2 text-sm"
          />

          <input
            type="datetime-local"
            value={scheduledAt}
            onChange={(e) => setScheduledAt(e.target.value)}
            className="w-full bg-[#111] border border-white/15 rounded-lg px-3 py-2 text-sm"
          />

          <div className="space-y-2">
            <div className="text-xs text-neutral-400">Target Accounts</div>
            <div className="flex flex-wrap gap-2">
              {accounts.map((a) => {
                const picked = selectedAccounts.includes(a.id);
                return (
                  <button
                    type="button"
                    key={a.id}
                    onClick={() => toggleAccount(a.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs border transition ${
                      picked ? "border-white bg-white/15 text-white" : "border-white/10 text-neutral-400"
                    }`}
                  >
                    {a.handle} ({PLATFORM_META[a.platform].label})
                  </button>
                );
              })}
            </div>
          </div>

          {message && <div className="text-xs text-emerald-400">{message}</div>}

          <button type="submit" className="w-full bg-white text-black font-medium py-2.5 rounded-lg text-sm hover:bg-neutral-200">
            Schedule Across Selected Accounts
          </button>
        </form>

        <div className="studio-card p-5 lg:col-span-3 space-y-3">
          <h2 className="font-medium text-sm">Scheduled & Published Queue ({schedules.length})</h2>
          {schedules.map((s) => (
            <div key={s.id} className="rounded-xl border border-white/10 bg-[#121212] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] uppercase px-2 py-0.5 rounded bg-white/10">{s.format}</span>
                  <span className="font-medium text-sm">{s.title}</span>
                </div>
                <div className="text-xs text-neutral-400">
                  {new Date(s.scheduledAt).toLocaleString()} · {s.platforms.map((p) => PLATFORM_META[p].label).join(", ")}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className={`text-xs uppercase px-2.5 py-1 rounded-full ${s.status === "published" ? "bg-emerald-500/20 text-emerald-400" : "bg-amber-500/20 text-amber-300"}`}>
                  {s.status}
                </span>
                {s.status !== "published" && (
                  <button
                    onClick={async () => {
                      await apiFetch(`/api/schedules/${s.id}/publish`, { method: "POST" });
                      await refresh();
                    }}
                    className="p-2 rounded-lg border border-white/15 hover:bg-white/10"
                    title="Publish Now"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  onClick={async () => {
                    await apiFetch(`/api/schedules/${s.id}`, { method: "DELETE" });
                    await refresh();
                  }}
                  className="p-2 rounded-lg border border-white/15 text-rose-400 hover:bg-rose-500/10"
                  title="Delete"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
