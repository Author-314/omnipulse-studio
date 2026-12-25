"use client";
import { useState, useEffect } from "react";
import { CalendarDays, RefreshCw } from "lucide-react";
import { PlatformIcon } from "@/components/PlatformIcon";
import { apiFetch, PLATFORM_META } from "@/lib/api";
import type { ConnectedAccount } from "@/lib/server/types";
import type { Payload } from "@/lib/server/publish";
type Item = {
  id: string;
  account_id: string;
  platform: ConnectedAccount["platform"];
  run_at: string;
  state: string;
  payload: Payload;
  error?: string;
  remote_id?: string;
};
function local(date: Date) {
  return new Date(+date - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
function instant(s: string) {
  const t = new Date(s);
  if (!Number.isFinite(+t) || local(t) !== s || +t <= Date.now())
    throw Error("Choose a valid future time in your local time zone.");
  return t.toISOString();
}
export default function Scheduler() {
  const [items, setItems] = useState<Item[]>([]),
    [accounts, setAccounts] = useState<ConnectedAccount[]>([]),
    [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(""),
    [error, setError] = useState(""),
    [time, setTime] = useState(""),
    [zone, setZone] = useState(""),
    [media, setMedia] = useState(""),
    [format, setFormat] = useState("short"),
    [filter, setFilter] = useState(""),
    [edit, setEdit] = useState(""),
    [newTime, setNewTime] = useState(""),
    [privacy, setPrivacy] = useState("private");
  async function refresh() {
    const res = await apiFetch<{ schedules: Item[]; enabled: boolean }>(
      "/api/schedules",
    );
    setItems(res.schedules);
    setReady(res.enabled);
  }
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    setZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
    setTime(
      local(
        new Date(
          Date.now() + Number(localStorage.getItem("lead") || 60) * 60000,
        ),
      ),
    );
    setPrivacy(localStorage.getItem("visibility") || "private");
    void run(async () => {
      await Promise.all([
        refresh(),
        apiFetch<{ accounts: ConnectedAccount[] }>("/api/accounts").then((r) =>
          setAccounts(r.accounts),
        ),
      ]);
    });
  }, []);
  useEffect(() => {
    if (
      !items.some((i) =>
        ["checking", "processing", "scheduled"].includes(i.state),
      )
    )
      return;
    const id = setInterval(() => {
      if (!busy) refresh().catch((e) => setError(e.message));
    }, 30000);
    return () => clearInterval(id);
  }, [items, busy]);
  async function upload(file: File) {
    setMedia("");
    if (file.size > 50 * 1024 * 1024) throw Error("Use a file up to 50 MB.");
    const { url, upload } = await apiFetch<{ url: string; upload: string }>(
      "/api/media",
      {
        method: "POST",
        body: JSON.stringify({ extension: file.name.split(".").pop() }),
      },
    );
    const res = await fetch(upload, {
      method: "PUT",
      body: file,
      headers: { "Content-Type": file.type },
    });
    if (!res.ok)
      throw Error("Upload failed. Check the file and storage limit.");
    setMedia(url);
    setNotice(
      "Uploaded. Review visibility and destinations before scheduling.",
    );
  }
  const days = new Map<string, Item[]>();
  const search = filter.trim().toLowerCase();
  for (const item of [...items].sort(
    (a, b) => Date.parse(a.run_at) - Date.parse(b.run_at),
  )) {
    const accountName = accounts.find(
      (account) => account.id === item.account_id,
    )?.displayName;
    if (
      ![item.payload.title, item.platform, item.state, accountName]
        .join(" ")
        .toLowerCase()
        .includes(search)
    )
      continue;
    const day = new Date(item.run_at).toLocaleDateString(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    });
    const posts = days.get(day);
    if (posts) posts.push(item);
    else days.set(day, [item]);
  }

  return (
    <div className="stack scheduler">
      <div className="row">
        <div>
          <h1>Scheduler</h1>
          <p>{zone ? "Times shown in " + zone : "Publishing calendar"}</p>
        </div>
        <button
          className="secondary"
          disabled={busy}
          onClick={() => run(refresh)}
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {!ready && !busy && (
        <p>
          Scheduling is offline. See the{" "}
          <a href="/how-to">worker setup guide</a>.
        </p>
      )}
      <div className="scheduler-grid">
        <section className="panel queue" aria-labelledby="queue-heading">
          <h2 id="queue-heading">
            Queue and history <small>({items.length})</small>
          </h2>
          <label>
            Filter posts
            <input
              type="search"
              placeholder="Title, platform or status"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          </label>
          {!items.length && (
            <p className="queue-empty">
              Your scheduled posts will appear here, one entry per destination.
            </p>
          )}
          {days.size === 0 && items.length > 0 && (
            <p className="queue-empty">No posts match this filter.</p>
          )}
          {Array.from(days, ([day, posts]) => (
            <div className="stack queue-group" key={day}>
              <h3 className="queue-date">{day}</h3>
              {posts.map((i) => {
                const url = "/api/schedules/" + i.id;
                return (
                  <div key={i.id} className="entry stack" data-state={i.state}>
                    <div>
                      <div className="row">
                        <b>{i.payload.title}</b>
                        <span className="queue-status">{i.state}</span>
                      </div>
                      <p className="post-destination">
                        <PlatformIcon id={i.platform} />
                        {PLATFORM_META[i.platform].label} ·{" "}
                        {accounts.find((a) => a.id === i.account_id)
                          ?.displayName || i.account_id}
                      </p>
                      <small className="post-time">
                        <time dateTime={i.run_at}>
                          {new Date(i.run_at).toLocaleTimeString([], {
                            hour: "numeric",
                            minute: "2-digit",
                          })}
                        </time>{" "}
                        ·{" "}
                        {i.platform === "youtube"
                          ? i.payload.privacy
                          : i.payload.format}
                      </small>
                    </div>
                    {i.error && <p role="alert">{i.error}</p>}
                    {i.remote_id && (
                      <p>
                        Platform receipt {i.remote_id}. Check visibility and
                        processing on the platform.
                      </p>
                    )}
                    <div className="row">
                      {["scheduled", "failed", "paused"].includes(i.state) && (
                        <>
                          <button
                            disabled={busy}
                            className="secondary"
                            onClick={() => {
                              if (
                                confirm(
                                  "Send " +
                                    i.payload.title +
                                    " to " +
                                    i.platform +
                                    " now?",
                                )
                              )
                                void run(async () => {
                                  await apiFetch(url + "/publish", {
                                    method: "POST",
                                  });
                                  await refresh();
                                });
                            }}
                          >
                            Publish now
                          </button>
                          <button
                            className="secondary"
                            onClick={() => {
                              setEdit(i.id);
                              setNewTime(local(new Date(i.run_at)));
                            }}
                          >
                            Reschedule
                          </button>
                        </>
                      )}
                      {i.state !== "processing" && (
                        <button
                          disabled={busy}
                          className="secondary"
                          onClick={() => {
                            if (
                              confirm(
                                "Remove this entry? Posts already sent will stay on the platform.",
                              )
                            )
                              void run(async () => {
                                await apiFetch(url, { method: "DELETE" });
                                await refresh();
                              });
                          }}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    {edit === i.id && (
                      <div className="stack">
                        <label>
                          New local time
                          <input
                            type="datetime-local"
                            value={newTime}
                            onChange={(e) => setNewTime(e.target.value)}
                          />
                        </label>
                        <button
                          className="action"
                          disabled={busy}
                          onClick={() =>
                            run(async () => {
                              await apiFetch(url, {
                                method: "PATCH",
                                body: JSON.stringify({
                                  scheduledAt: instant(newTime),
                                }),
                              });
                              setEdit("");
                              await refresh();
                            })
                          }
                        >
                          Save time
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </section>
        <form
          id="compose"
          className="panel composer"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget,
              data = new FormData(form);
            void run(async () => {
              const accountIds = data.getAll("account");
              if (!accountIds.length)
                throw Error("Select at least one account.");
              await apiFetch("/api/schedules", {
                method: "POST",
                body: JSON.stringify({
                  title: data.get("title"),
                  caption: data.get("caption"),
                  hashtags: data.get("hashtags"),
                  mediaUrl: media,
                  accountIds,
                  scheduledAt: instant(time),
                  timezone: zone,
                  format,
                  privacy,
                }),
              });
              form.reset();
              setMedia("");
              setNotice("Added to the queue.");
              await refresh();
            });
          }}
        >
          <h2>New post</h2>
          <fieldset className="stack">
            <legend className="mb-2">Destinations</legend>
            {accounts
              .filter((a) => a.status === "live")
              .map((a) => (
                <label key={a.id} className="check">
                  <input type="checkbox" name="account" value={a.id} />
                  {PLATFORM_META[a.platform].label} · {a.displayName}
                </label>
              ))}
            {!accounts.some((a) => a.status === "live") && (
              <p>
                <a href="/accounts">Connect or resume an account</a>
              </p>
            )}
          </fieldset>
          <label>
            Format
            <select value={format} onChange={(e) => setFormat(e.target.value)}>
              <option value="short">Short video / Reel</option>
              <option value="video">Video</option>
              <option value="post">Photo · Facebook or Instagram</option>
            </select>
          </label>
          <label>
            Title
            <input name="title" maxLength={100} required />
          </label>
          <label>
            Caption
            <textarea name="caption" rows={3} maxLength={1800} />
          </label>
          <label>
            Hashtags
            <input
              name="hashtags"
              placeholder="#behindthescenes"
              maxLength={250}
            />
          </label>
          <small>
            Anyone with the file link can view the original, even for private
            YouTube posts. Upload only media you can share publicly.
          </small>
          <label>
            Upload MP4, MOV or JPEG · up to 50 MB
            <input
              disabled={busy || !ready}
              type="file"
              accept=".mp4,.mov,.jpg,.jpeg"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void run(() => upload(file));
              }}
            />
          </label>
          <label>
            Studio media URL
            <input
              required
              type="url"
              value={media}
              placeholder="Link from the studio-media bucket"
              onChange={(e) => setMedia(e.target.value)}
            />
          </label>
          <label>
            Publish time · {zone}
            <input
              required
              type="datetime-local"
              value={time}
              onChange={(e) => setTime(e.target.value)}
            />
          </label>
          <label>
            YouTube visibility
            <select
              value={privacy}
              onChange={(e) => setPrivacy(e.target.value)}
            >
              <option value="private">Private</option>
              <option value="unlisted">Unlisted</option>
              <option value="public">Public</option>
            </select>
          </label>
          <small>
            Facebook and Instagram use the destination’s audience. Instagram
            videos are sent as Reels. Facebook receives a Page video. YouTube
            determines Shorts eligibility.
          </small>
          <button className="action" disabled={busy || !ready}>
            <CalendarDays size={17} />
            Schedule post
          </button>
        </form>
      </div>
    </div>
  );
}
