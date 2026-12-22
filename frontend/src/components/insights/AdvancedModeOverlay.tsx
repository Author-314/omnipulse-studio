"use client";

import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  ChevronDown,
  ChevronUp,
  Download,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Radio,
  Search,
  X,
} from "lucide-react";
import { fmtCompact } from "@/lib/api";
import { DATE_RANGE_META, defaultInsightsAdapter } from "@/lib/insights/adapter";
import { HourlyBarChart } from "./HourlyBarChart";
import { TimeSeriesChart } from "./TimeSeriesChart";
import type { AdvancedReportId, DateRangePreset, InsightsDataBundle } from "@/lib/insights/types";

const POPULAR_REPORTS: { id: AdvancedReportId; label: string; breakdown: string }[] = [
  { id: "top_content_28d", label: "Top content", breakdown: "Content" },
  { id: "traffic_sources_28d", label: "Traffic sources", breakdown: "Traffic source" },
  { id: "top_geographies_28d", label: "Top geographies", breakdown: "Geography" },
];

const SPECIAL_REPORTS: { id: AdvancedReportId; label: string; breakdown: string }[] = [
  { id: "audience_age_gender", label: "Audience by age and gender", breakdown: "Age & gender" },
  { id: "audience_size_growth", label: "Audience size and growth", breakdown: "Content" },
  { id: "audience_retention", label: "Audience retention", breakdown: "Content" },
  { id: "first_24h_performance", label: "Recent video performance", breakdown: "Content" },
  { id: "realtime_performance", label: "48-hour performance", breakdown: "Content" },
  { id: "live_subscriber_count", label: "Subscriber count", breakdown: "Channel" },
];

type MetricColKey = "views" | "watchHours" | "subscribers" | "impressions" | "ctrPct";

const ALL_METRIC_COLS: { key: MetricColKey; label: string }[] = [
  { key: "views", label: "Views" },
  { key: "watchHours", label: "Watch time (hours)" },
  { key: "subscribers", label: "Subscribers" },
  { key: "impressions", label: "Impressions" },
  { key: "ctrPct", label: "CTR (%)" },
];

export function AdvancedModeOverlay({
  open,
  reportId,
  onReportChange,
  range,
  onRangeChange,
  data,
  live48hOffset,
  liveSubOffset,
  onClose,
}: {
  open: boolean;
  reportId: AdvancedReportId;
  onReportChange: (id: AdvancedReportId) => void;
  range: DateRangePreset;
  onRangeChange: (next: DateRangePreset) => void;
  data: InsightsDataBundle;
  live48hOffset: number;
  liveSubOffset: number;
  onClose: () => void;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [reportMenuOpen, setReportMenuOpen] = useState(false);
  const [showChart, setShowChart] = useState(true);
  const [saved, setSaved] = useState(false);
  const [chartType, setChartType] = useState<"line" | "bar">("line");
  const [granularity, setGranularity] = useState<"daily" | "weekly">("daily");
  const [filterText, setFilterText] = useState("");
  const [visibleMetrics, setVisibleMetrics] = useState<MetricColKey[]>(["views", "watchHours", "subscribers"]);
  const [sortBy, setSortBy] = useState<MetricColKey>("views");
  const [sortDir, setSortDir] = useState<"desc" | "asc">("desc");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [growthExpanded, setGrowthExpanded] = useState(true);

  if (!open) return null;

  const allReports = [...POPULAR_REPORTS, ...SPECIAL_REPORTS];
  const currentMeta = allReports.find((r) => r.id === reportId) ?? POPULAR_REPORTS[0];
  const rawRows = data.advanced.byReport[reportId] ?? [];
  const filteredRows = rawRows
    .filter((r) => !filterText.trim() || r.label.toLowerCase().includes(filterText.toLowerCase()))
    .sort((a, b) => (sortDir === "desc" ? b[sortBy] - a[sortBy] : a[sortBy] - b[sortBy]));

  const totals = {
    views: filteredRows.reduce((s, r) => s + r.views, 0),
    watchHours: Number(filteredRows.reduce((s, r) => s + r.watchHours, 0).toFixed(1)),
    subscribers: filteredRows.reduce((s, r) => s + r.subscribers, 0),
    impressions: filteredRows.reduce((s, r) => s + r.impressions, 0),
    ctrPct: filteredRows.length
      ? Number((filteredRows.reduce((s, r) => s + r.ctrPct, 0) / filteredRows.length).toFixed(1))
      : 0,
  };

  const toggleSort = (col: MetricColKey) => {
    if (sortBy === col) setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    else {
      setSortBy(col);
      setSortDir("desc");
    }
  };

  const addNextMetricCol = () => {
    const next = ALL_METRIC_COLS.find((c) => !visibleMetrics.includes(c.key));
    if (next) setVisibleMetrics((prev) => [...prev, next.key]);
  };

  const handleExport = () => {
    const headers = [currentMeta.breakdown, ...visibleMetrics.map((k) => ALL_METRIC_COLS.find((c) => c.key === k)!.label)];
    const rows = filteredRows.map((r) => [r.label, ...visibleMetrics.map((k) => r[k])]);
    defaultInsightsAdapter.exportCsv(`advanced-${reportId}.csv`, headers, rows);
  };

  const primaryMetricLabel = ALL_METRIC_COLS.find((c) => c.key === sortBy)?.label ?? "Views";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Advanced mode"
      className="fixed inset-0 z-50 bg-[#06070a] text-white flex flex-col overflow-hidden"
    >
      <div className="h-[2px] shrink-0 bg-gradient-to-r from-[#7c6df6] via-[#38bdf8] to-[#fb7185]" />

      {/* Overlay Header matching StudioShell */}
      <header className="h-14 shrink-0 border-b border-white/[0.08] px-4 flex items-center justify-between gap-3 bg-[#06070a]/90 backdrop-blur-xl">
        <div className="flex items-center gap-3">
          {reportId !== "live_subscriber_count" && (
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label="Toggle controls sidebar"
              className="p-2 rounded-full hover:bg-white/[0.08] text-slate-300 hover:text-white transition"
            >
              {sidebarOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
            </button>
          )}
          <span className="font-display font-bold text-sm tracking-tight text-white">Advanced mode</span>

          {/* Grouped Report Preset Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setReportMenuOpen((v) => !v)}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/15 text-xs font-medium text-slate-100 transition"
            >
              <span>Report: {currentMeta.label}</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>

            {reportMenuOpen && (
              <div className="absolute left-0 mt-2 w-72 rounded-2xl bg-[#0d1017] border border-white/15 shadow-2xl py-2 z-50">
                <div className="px-3.5 py-1 text-[10px] uppercase tracking-wider text-slate-400">Popular</div>
                {POPULAR_REPORTS.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      onReportChange(r.id);
                      setReportMenuOpen(false);
                    }}
                    className={`w-full text-left px-3.5 py-2 text-xs hover:bg-white/[0.06] transition ${
                      reportId === r.id ? "text-white font-semibold bg-[#7c6df6]/15" : "text-slate-300"
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
                <div className="my-1.5 border-t border-white/10" />
                <div className="px-3.5 py-1 text-[10px] uppercase tracking-wider text-slate-400">
                  Special reports
                </div>
                {SPECIAL_REPORTS.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      onReportChange(r.id);
                      setReportMenuOpen(false);
                    }}
                    className={`w-full text-left px-3.5 py-2 text-xs hover:bg-white/[0.06] transition ${
                      reportId === r.id ? "text-white font-semibold bg-[#7c6df6]/15" : "text-slate-300"
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Advanced mode"
            className="p-2 rounded-full hover:bg-white/[0.08] text-slate-300 hover:text-white transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* SPECIAL LAYOUT: SUBSCRIBER COUNT */}
      {reportId === "live_subscriber_count" ? (
        <div className="flex-1 overflow-y-auto flex flex-col items-center pb-10">
          <div className="w-full bg-gradient-to-b from-[#0d1220] to-[#06070a] border-b border-white/[0.08] py-8 flex flex-col items-center relative">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-sky-400">
              <span className="h-2 w-2 rounded-full bg-sky-400 animate-pulse" />
              Live channel count
            </div>
            <div className="mt-2 h-9 w-9 rounded-xl bg-[#7c6df6]/15 border border-[#7c6df6]/30 flex items-center justify-center">
              <Radio className="w-5 h-5 text-[#c4b5fd]" />
            </div>

            <div className="translate-y-10 h-20 w-20 rounded-full p-[2px] bg-gradient-to-br from-[#7c6df6] via-[#38bdf8] to-[#fb7185] shadow-xl">
              {data.channel.avatarUrl ? (
                <img
                  src={data.channel.avatarUrl}
                  alt={data.channel.name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full rounded-full object-cover bg-[#06070a]"
                />
              ) : (
                <div className="h-full w-full rounded-full bg-[#0d1017] flex items-center justify-center text-2xl font-bold">
                  {data.channel.avatarInitials}
                </div>
              )}
            </div>
          </div>

          <div className="mt-14 text-center space-y-2 px-4">
            <div className="text-sm font-medium text-slate-300">
              {data.channel.name} · {data.channel.handle}
            </div>
            <div className="font-mono-num text-6xl sm:text-7xl font-bold tracking-tight text-gradient-aurora">
              {(data.channel.totalSubscribers + liveSubOffset).toLocaleString()}
            </div>
            <div className="text-xs text-slate-400">Total subscribers</div>
          </div>

          <div className="w-full max-w-4xl px-5 mt-10">
            <div className="studio-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-display font-semibold text-sm">Channel growth</div>
                  <div className="text-xs text-slate-400">
                    Total subscribers · {data.rangeDatesSubtitle}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={range}
                    onChange={(e) => onRangeChange(e.target.value as DateRangePreset)}
                    aria-label="Channel growth date range"
                    className="rounded-xl bg-[#0d1017] border border-white/15 px-3 py-1.5 text-xs text-white"
                  >
                    <option value="7d">Last 7 days</option>
                    <option value="28d">Last 28 days</option>
                    <option value="90d">Last 90 days</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setGrowthExpanded((v) => !v)}
                    aria-label="Toggle channel growth chart"
                    className="p-1.5 rounded-full hover:bg-white/[0.08]"
                  >
                    {growthExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {growthExpanded && (
                <TimeSeriesChart
                  data={data.advanced.subscriberGrowth28d}
                  height={210}
                  color="#38bdf8"
                  ariaLabel="Total subscribers growth chart"
                />
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Left Controls Sidebar */}
          {sidebarOpen && (
            <aside className="w-64 shrink-0 border-r border-white/[0.08] bg-[#0a0d14] p-4 overflow-y-auto space-y-4 text-xs">
              <div className="space-y-1">
                <label className="text-slate-400 block">Channel</label>
                <div className="rounded-xl bg-[#0d1017] border border-white/10 px-3 py-2 text-white flex items-center gap-2">
                  {data.channel.avatarUrl ? (
                    <img
                      src={data.channel.avatarUrl}
                      alt={data.channel.name}
                      referrerPolicy="no-referrer"
                      className="h-5 w-5 rounded-full object-cover shrink-0"
                    />
                  ) : null}
                  <span className="truncate">{data.channel.name}</span>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-slate-400 block">Date range</label>
                <select
                  value={range}
                  onChange={(e) => onRangeChange(e.target.value as DateRangePreset)}
                  className="w-full rounded-xl bg-[#0d1017] border border-white/15 px-3 py-2 text-white"
                >
                  {Object.entries(DATE_RANGE_META).map(([k, m]) => (
                    <option key={k} value={k}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-slate-400 block">Breakdown</label>
                <select
                  value={reportId}
                  onChange={(e) => onReportChange(e.target.value as AdvancedReportId)}
                  className="w-full rounded-xl bg-[#0d1017] border border-white/15 px-3 py-2 text-white"
                >
                  <option value="top_content_28d">Content</option>
                  <option value="traffic_sources_28d">Traffic source</option>
                  <option value="top_geographies_28d">Geography</option>
                  <option value="realtime_performance">48-hour performance</option>
                  <option value="live_subscriber_count">Subscriber count</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <span className="text-slate-400 block">Metrics</span>
                {ALL_METRIC_COLS.map((m) => {
                  const checked = visibleMetrics.includes(m.key);
                  return (
                    <label key={m.key} className="flex items-center gap-2 text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        className="accent-[#7c6df6]"
                        onChange={() =>
                          setVisibleMetrics((prev) =>
                            checked
                              ? prev.length > 1
                                ? prev.filter((x) => x !== m.key)
                                : prev
                              : [...prev, m.key]
                          )
                        }
                      />
                      {m.label}
                    </label>
                  );
                })}
              </div>

              <div className="space-y-1">
                <label className="text-slate-400 block">Filter</label>
                <div className="flex items-center gap-2 rounded-xl bg-[#0d1017] border border-white/15 px-2.5 py-2">
                  <Search className="w-3.5 h-3.5 text-slate-400" />
                  <input
                    value={filterText}
                    onChange={(e) => setFilterText(e.target.value)}
                    placeholder="Filter rows..."
                    className="w-full bg-transparent text-white placeholder:text-slate-500 focus:outline-none"
                  />
                </div>
              </div>
            </aside>
          )}

          {/* Main Advanced Canvas */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {reportId === "realtime_performance" ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="inline-flex items-center gap-2 text-xs text-sky-400 font-medium">
                      <span className="h-2 w-2 rounded-full bg-sky-400 animate-pulse" />
                      Latest YouTube Analytics window
                    </div>
                    <h2 className="font-display text-xl font-bold mt-1">48-hour performance</h2>
                  </div>
                  <button
                    type="button"
                    onClick={handleExport}
                    className="btn-aurora inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export CSV
                  </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="studio-card p-5 space-y-3">
                    <div className="text-xs text-slate-400">Views · Latest 48 hours</div>
                    <div className="font-mono-num text-3xl font-bold text-gradient-aurora">
                      {(data.overview.realtime48hTotal + live48hOffset).toLocaleString()}
                    </div>
                    <HourlyBarChart bars={data.overview.realtime48hBars} height={110} />
                  </div>
                  <div className="studio-card p-5 space-y-3">
                    <div className="text-xs text-slate-400">Views · {data.rangeLabel}</div>
                    <div className="font-mono-num text-3xl font-bold">
                      {data.overview.views.value.toLocaleString()}
                    </div>
                    <TimeSeriesChart data={data.overview.viewsSeries} height={110} compact />
                  </div>
                </div>

                <div className="studio-card overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/10 text-slate-400">
                      <tr>
                        <th className="p-3.5">Content</th>
                        <th className="p-3.5">Published</th>
                        <th className="p-3.5">Views</th>
                        <th className="p-3.5">Watch time (hrs)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {filteredRows.map((row) => (
                        <tr key={row.id} className="hover:bg-white/[0.04]">
                          <td className="p-3.5">
                            <div className="flex items-center gap-3">
                              <div
                                className="h-9 w-16 rounded-md shrink-0 relative overflow-hidden ring-1 ring-white/10"
                                style={{
                                  background: row.thumbGradient
                                    ? `linear-gradient(135deg, ${row.thumbGradient[0]}, ${row.thumbGradient[1]})`
                                    : "#0d1017",
                                }}
                              >
                                {row.thumbnailUrl && (
                                  <img
                                    src={row.thumbnailUrl}
                                    alt={row.label}
                                    referrerPolicy="no-referrer"
                                    className="h-full w-full object-cover"
                                  />
                                )}
                                {row.durationLabel && row.durationLabel !== "0:00" && (
                                  <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-black/80 text-[9px] font-mono-num text-white">
                                    {row.durationLabel}
                                  </span>
                                )}
                              </div>
                              <span className="font-medium text-white line-clamp-1">{row.label}</span>
                            </div>
                          </td>
                          <td className="p-3.5 text-slate-400 font-mono-num">{row.publishDate ?? "—"}</td>
                          <td className="p-3.5 font-mono-num">{row.views.toLocaleString()}</td>
                          <td className="p-3.5 font-mono-num">{row.watchHours.toFixed(1)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-bold">
                      {primaryMetricLabel} by {currentMeta.breakdown}
                    </h2>
                    <div className="text-xs text-slate-400 mt-0.5">{data.rangeDatesSubtitle}</div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer mr-1">
                      <input
                        type="checkbox"
                        className="accent-[#7c6df6]"
                        checked={showChart}
                        onChange={(e) => setShowChart(e.target.checked)}
                      />
                      Show chart
                    </label>
                    <select
                      value={chartType}
                      onChange={(e) => setChartType(e.target.value as "line" | "bar")}
                      className="rounded-xl bg-[#0d1017] border border-white/15 px-2.5 py-1.5 text-xs text-white"
                    >
                      <option value="line">Line chart</option>
                      <option value="bar">Bar chart</option>
                    </select>
                    <select
                      value={granularity}
                      onChange={(e) => setGranularity(e.target.value as "daily" | "weekly")}
                      className="rounded-xl bg-[#0d1017] border border-white/15 px-2.5 py-1.5 text-xs text-white"
                    >
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setSaved((v) => !v)}
                      title="Save report"
                      className={`p-2 rounded-full border border-white/15 hover:bg-white/[0.08] ${
                        saved ? "text-[#c4b5fd] border-[#7c6df6]/40" : "text-slate-300"
                      }`}
                    >
                      <Bookmark className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleExport}
                      className="btn-aurora inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full font-semibold text-xs"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export CSV
                    </button>
                  </div>
                </div>

                {showChart && (
                  <div className="studio-card p-5">
                    {chartType === "line" ? (
                      <TimeSeriesChart
                        data={
                          granularity === "weekly"
                            ? data.overview.viewsSeries.filter((_, idx) => idx % 3 === 0)
                            : data.overview.viewsSeries
                        }
                        height={220}
                        showPublishBadges
                        ariaLabel="Advanced report trend"
                      />
                    ) : (
                      <HourlyBarChart bars={data.overview.realtime48hBars} height={170} />
                    )}
                  </div>
                )}

                <div className="studio-card overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/10 text-slate-400">
                      <tr>
                        <th className="p-3 w-8" />
                        <th className="p-3">{currentMeta.breakdown}</th>
                        {currentMeta.breakdown === "Content" && <th className="p-3">Publish date</th>}
                        {visibleMetrics.map((col) => (
                          <th key={col} className="p-3">
                            <button
                              type="button"
                              onClick={() => toggleSort(col)}
                              className="inline-flex items-center gap-1 hover:text-white"
                            >
                              {ALL_METRIC_COLS.find((c) => c.key === col)?.label}
                              {sortBy === col &&
                                (sortDir === "desc" ? <ArrowDown className="w-3 h-3" /> : <ArrowUp className="w-3 h-3" />)}
                            </button>
                          </th>
                        ))}
                        <th className="p-3 w-10">
                          <button
                            type="button"
                            onClick={addNextMetricCol}
                            title="Add metric column"
                            className="p-1 rounded hover:bg-white/[0.08]"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      <tr className="bg-white/[0.03] font-semibold text-white">
                        <td className="p-3" />
                        <td className="p-3">Total</td>
                        {currentMeta.breakdown === "Content" && <td className="p-3 text-slate-400">—</td>}
                        {visibleMetrics.map((col) => (
                          <td key={col} className="p-3 font-mono-num">
                            {col === "ctrPct" ? `${totals.ctrPct}%` : totals[col].toLocaleString()}
                          </td>
                        ))}
                        <td className="p-3" />
                      </tr>

                      {filteredRows.map((row) => {
                        const checked = selectedIds.includes(row.id);
                        return (
                          <tr key={row.id} className="hover:bg-white/[0.04]">
                            <td className="p-3">
                              <input
                                type="checkbox"
                                className="accent-[#7c6df6]"
                                checked={checked}
                                onChange={() =>
                                  setSelectedIds((prev) =>
                                    checked ? prev.filter((x) => x !== row.id) : [...prev, row.id]
                                  )
                                }
                              />
                            </td>
                            <td className="p-3">
                              <div className="flex items-center gap-3">
                                {(row.thumbnailUrl || row.thumbGradient) && (
                                  <div
                                    className="h-9 w-16 rounded-md shrink-0 relative overflow-hidden ring-1 ring-white/10"
                                    style={{
                                      background: row.thumbGradient
                                        ? `linear-gradient(135deg, ${row.thumbGradient[0]}, ${row.thumbGradient[1]})`
                                        : "#0d1017",
                                    }}
                                  >
                                    {row.thumbnailUrl && (
                                      <img
                                        src={row.thumbnailUrl}
                                        alt={row.label}
                                        referrerPolicy="no-referrer"
                                        className="h-full w-full object-cover"
                                      />
                                    )}
                                    {row.durationLabel && row.durationLabel !== "0:00" && (
                                      <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-black/80 text-[9px] font-mono-num text-white">
                                        {row.durationLabel}
                                      </span>
                                    )}
                                  </div>
                                )}
                                <div>
                                  <div className="font-medium text-white hover:underline cursor-pointer">
                                    {row.label}
                                  </div>
                                  {row.sublabel && <div className="text-[11px] text-slate-400">{row.sublabel}</div>}
                                </div>
                              </div>
                            </td>
                            {currentMeta.breakdown === "Content" && (
                              <td className="p-3 text-slate-400 font-mono-num">{row.publishDate ?? "—"}</td>
                            )}
                            {visibleMetrics.map((col) => {
                              const share =
                                col !== "ctrPct" && totals[col] > 0
                                  ? ` (${((row[col] / totals[col]) * 100).toFixed(1)}%)`
                                  : "";
                              return (
                                <td key={col} className="p-3 font-mono-num text-slate-200">
                                  {col === "ctrPct" ? `${row.ctrPct}%` : `${fmtCompact(row[col])}${share}`}
                                </td>
                              );
                            })}
                            <td className="p-3" />
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
