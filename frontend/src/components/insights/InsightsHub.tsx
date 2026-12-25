"use client";
import { useDebounced } from "@/lib/useDebounced";
import { StudioImage } from "@/components/StudioImage";
import { useState, useEffect } from "react";
import { TimeSeriesChart } from "./TimeSeriesChart";
import type { TimeSeriesPoint, InsightsTabKey } from "@/lib/insights/types";
import { apiFetch, PLATFORM_META } from "@/lib/api";
import type { ConnectedAccount } from "@/lib/server/types";
type Video = {
  id: string;
  title: string;
  views: number | null;
  lifetimeViews?: number;
  thumbnailUrl?: string;
  publishedAt: string;
  permalink?: string;
  watchHours?: number;
};
type Segment = { label: string; pct: number };
type Report = {
  notice?: string;
  videoNotice?: string;
  error?: string;
  connected?: boolean;
  nextPage?: string;
  videos?: Video[];
  dailySeries?: TimeSeriesPoint[];
  trafficSources?: Segment[];
  geographies?: Segment[];
  deviceTypes?: Segment[];
  totals?: { views: number; watchTimeHours: number; subscribersDelta: number };
};
function Breakdown({ title, data }: { title: string; data?: Segment[] }) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      {!data?.length ? (
        <p>No breakdown available.</p>
      ) : (
        data.map((s, i) => (
          <div key={i}>
            <div className="row">
              <span>{s.label}</span>
              <b>{s.pct}%</b>
            </div>
            <progress
              className="w-full accent-[var(--ui-good)]"
              max="100"
              value={s.pct}
            />
          </div>
        ))
      )}
    </section>
  );
}
function download(rows: Video[]) {
  const csv = [
    ["Title", "Lifetime views", "Period views", "Published"],
    ...rows.map((v) => [
      v.title,
      v.lifetimeViews ?? v.views,
      v.lifetimeViews == null ? "" : v.views,
      v.publishedAt,
    ]),
  ]
    .map((row) =>
      row
        .map(
          (v) =>
            '"' +
            String(v ?? "")
              .replace(/^([\s]*[=+@-])/, "'$1")
              .replaceAll('"', '""') +
            '"',
        )
        .join(","),
    )
    .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = "studio-content.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function InsightsHub({ activeTab }: { activeTab: InsightsTabKey }) {
  const [accounts, A] = useState<ConnectedAccount[]>([]),
    [id, I] = useState(""),
    [range, R] = useState("28d"),
    [report, S] = useState<Report>(),
    [error, E] = useState(""),
    [page, P] = useState(""),
    [previous, H] = useState<string[]>([]),
    [query, Q] = useState(""),
    [video, V] = useState<Video>(),
    [details, D] = useState<Report>(),
    [version, B] = useState(0);
  const account = accounts.find((a) => a.id === id),
    yt = account?.platform === "youtube";
  useEffect(() => {
    R(localStorage.getItem("range") || "28d");
    apiFetch<{ accounts: ConnectedAccount[] }>("/api/accounts")
      .then((r) => {
        A(r.accounts);
        I(r.accounts[0]?.id || "");
        if (!r.accounts.length) E("Connect an account to view insights.");
      })
      .catch((e) => E(e.message));
  }, []);
  useEffect(() => {
    if (!id) return;
    let active = true;
    S(undefined);
    E("");
    V(undefined);
    apiFetch<Report>(
      "/api/" +
        (yt ? "youtube" : "meta") +
        "/insights?range=" +
        range +
        "&accountId=" +
        encodeURIComponent(id) +
        "&page=" +
        encodeURIComponent(page),
    )
      .then((r) => {
        if (active) S(r);
      })
      .catch((e) => {
        if (active) E(e.message);
      });
    return () => {
      active = false;
    };
  }, [id, range, page, version, yt]);
  useEffect(() => {
    D(undefined);
    if (!video || !yt) return;
    let active = true;
    apiFetch<Report>(
      "/api/youtube/video-insights?range=" +
        range +
        "&videoId=" +
        encodeURIComponent(video.id),
    )
      .then((r) => {
        if (active) D(r);
      })
      .catch((e) => {
        if (active) D({ error: e.message });
      });
    return () => {
      active = false;
    };
  }, [video, yt, range]);
  const debouncedQuery = useDebounced(query.trim().toLowerCase());
  const rows = (report?.videos || []).filter((v) =>
    v.title.toLowerCase().includes(debouncedQuery),
  );
  const tabs = [
    ["hub_overview", "Overview"],
    ["hub_content", "Content"],
    ["hub_audience", "Audience"],
  ];
  return (
    <div className="stack">
      <div className="row">
        <h1>Insights</h1>
        <label className="control">
          Account
          <select
            value={id}
            onChange={(e) => {
              I(e.target.value);
              P("");
              H([]);
            }}
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.displayName} · {PLATFORM_META[a.platform].label}
              </option>
            ))}
          </select>
        </label>
        {yt && (
          <label className="control">
            Reporting period
            <select value={range} onChange={(e) => R(e.target.value)}>
              {[7, 28, 90, 365].map((n) => (
                <option key={n} value={n + "d"}>
                  Last {n} days
                </option>
              ))}
              <option value="lifetime">Lifetime</option>
            </select>
          </label>
        )}
        <button className="secondary" onClick={() => B(version + 1)}>
          Refresh
        </button>
      </div>
      <div className="row" style={{ justifyContent: "start" }}>
        {tabs.map(([key, label]) => (
          <a
            key={key}
            className={key === activeTab ? "action" : "secondary"}
            href={"/analytics/" + key}
          >
            {label}
          </a>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      {!error && !report && (
        <section
          className="panel queue-loading"
          role="status"
          aria-label="Loading reports"
        >
          <span />
          <span />
          <span />
        </section>
      )}
      {report?.notice && <p>{report.notice}</p>}
      {report?.connected && (
        <>
          {activeTab === "hub_overview" && (
            <>
              <section className="panel">
                <div className="row">
                  <div>
                    <p>
                      {yt ? "Reported views" : "Total views on returned media"}
                    </p>
                    <b className="metric">
                      {report.dailySeries?.length || !yt
                        ? report.totals?.views.toLocaleString()
                        : "—"}
                    </b>
                  </div>
                  {yt && !!report.dailySeries?.length && (
                    <>
                      <div>
                        <p>Watch hours</p>
                        <b className="metric">
                          {report.totals?.watchTimeHours.toFixed(1)}
                        </b>
                      </div>
                      <div>
                        <p>Net subscribers</p>
                        <b className="metric">
                          {report.totals?.subscribersDelta}
                        </b>
                      </div>
                    </>
                  )}
                </div>
                {yt && !!report.dailySeries?.length && (
                  <TimeSeriesChart
                    data={report.dailySeries}
                    color="var(--ui-good)"
                  />
                )}
                <small>
                  {yt
                    ? "Reporting can lag behind channel activity."
                    : "Meta returns cumulative counts for recent media."}
                </small>
              </section>
              <Breakdown
                title={yt ? "Traffic sources" : "Content types"}
                data={report.trafficSources}
              />
            </>
          )}
          {activeTab === "hub_audience" && (
            <>
              <section className="panel">
                <p>Current followers / subscribers</p>
                <b className="metric">{account?.followers.toLocaleString()}</b>
              </section>
              <div className="split">
                <Breakdown title="Geography" data={report.geographies} />
                <Breakdown title="Devices" data={report.deviceTypes} />
              </div>
            </>
          )}
          {activeTab === "hub_content" && (
            <section className="panel">
              <div className="row">
                <label className="control">
                  Search this page
                  <input value={query} onChange={(e) => Q(e.target.value)} />
                </label>
                <button
                  className="secondary"
                  disabled={!rows.length}
                  onClick={() => download(rows)}
                >
                  Export visible CSV
                </button>
              </div>
              {yt && (
                <small>
                  Period views are available for up to 50 top videos. A dash
                  means no report was returned.
                </small>
              )}
              {report.videoNotice && <p>{report.videoNotice}</p>}
              {!rows.length && (
                <p>
                  {debouncedQuery
                    ? "No videos match this search."
                    : "This account has no videos in this report."}
                </p>
              )}
              {rows.map((v) => (
                <div className="entry stack" key={v.id}>
                  <button
                    className="row text-left"
                    onClick={() => V(video === v ? undefined : v)}
                    aria-expanded={video === v}
                  >
                    {v.thumbnailUrl && (
                      <StudioImage
                        width={94}
                        height={53}
                        className="rounded-lg"
                        alt=""
                        src={v.thumbnailUrl}
                      />
                    )}
                    <span className="flex-1 min-w-32">
                      <b>{v.title}</b>
                      <br />
                      <small>{v.publishedAt}</small>
                    </span>
                    <span>
                      {yt && (
                        <>
                          {v.views?.toLocaleString() ?? "—"} period
                          <br />
                        </>
                      )}
                      <small>
                        {(v.lifetimeViews ?? v.views)?.toLocaleString()}{" "}
                        lifetime
                      </small>
                    </span>
                  </button>
                  {video === v && (
                    <div className="stack">
                      {v.permalink?.startsWith("https://") && (
                        <p>
                          <a
                            target="_blank"
                            rel="noreferrer"
                            href={v.permalink}
                          >
                            Open on platform
                          </a>
                        </p>
                      )}
                      {yt &&
                        (details?.error ? (
                          <p>{details.error}</p>
                        ) : details?.dailySeries?.length ? (
                          <>
                            <TimeSeriesChart
                              data={details.dailySeries}
                              color="var(--ui-accent)"
                            />
                            <Breakdown
                              title="Video traffic"
                              data={details.trafficSources}
                            />
                          </>
                        ) : (
                          <p>
                            {details
                              ? "No report for this period."
                              : "Loading video…"}
                          </p>
                        ))}
                    </div>
                  )}
                </div>
              ))}
              <div className="row">
                {previous.length > 0 && (
                  <button
                    className="secondary"
                    onClick={() => {
                      P(previous.at(-1)!);
                      H(previous.slice(0, -1));
                    }}
                  >
                    Previous uploads
                  </button>
                )}
                {report.nextPage && (
                  <button
                    className="secondary"
                    onClick={() => {
                      H([...previous, page]);
                      P(report.nextPage!);
                    }}
                  >
                    Older uploads
                  </button>
                )}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
