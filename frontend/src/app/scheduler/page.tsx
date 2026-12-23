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
        <h1 className="text-2xl font-semibold tracking-tight text-[#fafafa]">Scheduler</h1>
        <p className="text-sm text-[#a1a1aa] mt-1">
          Queue Shorts, Reels, and posts across your connected channels.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <form onSubmit={handleSubmit} className="studio-card p-5 lg:col-span-2 space-y-4">
          <div className="flex items-center gap-2 font-medium text-sm text-[#fafafa]">
            <CalendarPlus className="w-4 h-4 text-[#a1a1aa]" /> New scheduled drop
          </div>

          <input
            required
            placeholder="Title (e.g. Why GPUs Beat CPUs in 40s)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full bg-[#09090b] border border-[#27272a] focus:border-[#3f3f46] rounded-md px-3 py-2 text-sm text-[#fafafa] placeholder:text-[#71717a]"
          />

          <div className="grid grid-cols-3 gap-2">
            {(["short", "video", "post"] as ContentFormat[]).map((f) => (
              <button
                type="button"
                key={f}
                onClick={() => setFormat(f)}
                className={`py-2 rounded-md text-xs font-medium capitalize border transition-colors ${
                  format === f
                    ? "bg-[#fafafa] text-[#09090b] border-[#fafafa]"
                    : "bg-[#09090b] border-[#27272a] text-[#a1a1aa] hover:text-[#fafafa]"
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          <textarea
            rows={3}
            placeholder="Caption"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            className="w-full bg-[#09090b] border border-[#27272a] focus:border-[#3f3f46] rounded-md px-3 py-2 text-sm text-[#fafafa] placeholder:text-[#71717a]"
          />

          <input
            placeholder="Hashtags"
            value={hashtags}
            onChange={(e) => setHashtags(e.target.value)}
            className="w-full bg-[#09090b] border border-[#27272a] focus:border-[#3f3f46] rounded-md px-3 py-2 text-sm text-[#fafafa] placeholder:text-[#71717a]"
          />

          <input
            required
            placeholder="Public HTTPS media URL"
            value={mediaUrl}
            onChange={(e) => setMediaUrl(e.target.value)}
            className="w-full bg-[#09090b] border border-[#27272a] focus:border-[#3f3f46] rounded-md px-3 py-2 text-sm text-[#fafafa] placeholder:text-[#71717a]"
          />

          <input
            type="datetime-local"
            value={scheduledAt}
            onChange={(e) => setScheduledAt(e.target.value)}
            className="w-full bg-[#09090b] border border-[#27272a] focus:border-[#3f3f46] rounded-md px-3 py-2 text-sm text-[#fafafa]"
          />

          <div className="space-y-2">
            <div className="text-xs text-[#a1a1aa]">Target accounts</div>
            <div className="flex flex-wrap gap-2">
              {accounts.map((a) => {
                const picked = selectedAccounts.includes(a.id);
                return (
                  <button
                    type="button"
                    key={a.id}
                    onClick={() => toggleAccount(a.id)}
                    className={`px-2.5 py-1.5 rounded-md text-xs border transition-colors ${
                      picked
                        ? "border-[#fafafa] bg-[#18181b] text-[#fafafa]"
                        : "border-[#27272a] bg-[#09090b] text-[#a1a1aa] hover:text-[#fafafa]"
                    }`}
                  >
                    {a.handle} ({PLATFORM_META[a.platform].label})
                  </button>
                );
              })}
            </div>
          </div>

          {message && <div className="text-xs text-[#22c55e]">{message}</div>}

          <button type="submit" className="btn-primary w-full py-2.5 text-xs">
            Schedule drop
          </button>
        </form>

        <div className="studio-card p-5 lg:col-span-3 space-y-3">
          <h2 className="font-medium text-sm text-[#fafafa]">Queue ({schedules.length})</h2>
          {schedules.length === 0 ? (
            <div className="rounded-lg border border-[#27272a] bg-[#09090b] p-8 text-center text-xs text-[#71717a]">
              No scheduled drops yet.
            </div>
          ) : (
            schedules.map((s) => (
              <div key={s.id} className="rounded-lg border border-[#27272a] bg-[#18181b] p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] capitalize px-2 py-0.5 rounded bg-[#111113] border border-[#27272a] text-[#a1a1aa]">
                      {s.format}
                    </span>
                    <span className="font-medium text-sm text-[#fafafa]">{s.title}</span>
                  </div>
                  <div className="text-xs text-[#a1a1aa]">
                    {new Date(s.scheduledAt).toLocaleString()} · {s.platforms.map((p) => PLATFORM_META[p].label).join(", ")}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`text-xs capitalize px-2.5 py-1 rounded-full ${
                      s.status === "published"
                        ? "bg-[#22c55e]/15 text-[#22c55e]"
                        : "bg-amber-500/15 text-amber-300"
                    }`}
                  >
                    {s.status}
                  </span>
                  {s.status !== "published" && (
                    <button
                      onClick={async () => {
                        await apiFetch(`/api/schedules/${s.id}/publish`, { method: "POST" });
                        await refresh();
                      }}
                      className="p-2 rounded-md border border-[#27272a] bg-[#111113] hover:border-[#3f3f46] text-[#fafafa]"
                      title="Publish now"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    onClick={async () => {
                      await apiFetch(`/api/schedules/${s.id}`, { method: "DELETE" });
                      await refresh();
                    }}
                    className="p-2 rounded-md border border-[#27272a] bg-[#111113] text-rose-400 hover:border-rose-500/40 hover:bg-rose-500/10"
                    title="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
