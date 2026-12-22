import type {
  AdvancedReportId,
  AdvancedRow,
  DateRangePreset,
  HeatmapCell,
  HourlyBar,
  InsightsDataBundle,
  TimeSeriesPoint,
  VideoSummaryItem,
} from "./types";

export interface InsightsAdapter {
  getInsights(range: DateRangePreset): InsightsDataBundle;
  exportCsv(filename: string, headers: string[], rows: (string | number)[][]): void;
}

export const DATE_RANGE_META: Record<DateRangePreset, { label: string; days: number; subtitle: string }> = {
  "7d": { label: "Last 7 days", days: 7, subtitle: "Dec 16 – Dec 22, 2026" },
  "28d": { label: "Last 28 days", days: 28, subtitle: "Nov 25 – Dec 22, 2026" },
  "90d": { label: "Last 90 days", days: 90, subtitle: "Sep 24 – Dec 22, 2026" },
  "365d": { label: "Last 365 days", days: 365, subtitle: "Dec 23, 2025 – Dec 22, 2026" },
  lifetime: { label: "Lifetime", days: 180, subtitle: "Since channel launch" },
  year_2026: { label: "2026", days: 90, subtitle: "Jan 1 – Dec 22, 2026" },
  year_2025: { label: "2025", days: 90, subtitle: "Jan 1 – Dec 31, 2025" },
  month_2026_11: { label: "November 2026", days: 30, subtitle: "Nov 1 – Nov 30, 2026" },
  month_2026_10: { label: "October 2026", days: 31, subtitle: "Oct 1 – Oct 31, 2026" },
  month_2026_09: { label: "September 2026", days: 30, subtitle: "Sep 1 – Sep 30, 2026" },
};

const VIDEOS: VideoSummaryItem[] = [
  {
    id: "vid_ai_db",
    title: "Why AI Agents Keep Breaking Production Databases",
    format: "short",
    durationLabel: "0:44",
    publishedAt: "Dec 20, 2026",
    views: 184200,
    engagedViews: 146800,
    watchHours: 1944,
    subscribersDelta: 842,
    avgViewPct: 86.4,
    likes: 14820,
    thumbGradient: ["#7e7bf6", "#1e1b4b"],
    live48hViews: 24820,
    live60mViews: 612,
    live48hBars: [320, 410, 480, 520, 610, 740, 820, 690, 540, 620, 790, 880, 910, 840, 760, 680],
    live60mBars: [42, 58, 64, 51, 72, 68, 84, 79, 66, 74, 88, 92],
  },
  {
    id: "vid_gpu_chip",
    title: "The Hidden Chip Behind Every Modern GPU Cluster",
    format: "short",
    durationLabel: "0:41",
    publishedAt: "Dec 18, 2026",
    views: 149800,
    engagedViews: 118400,
    watchHours: 1414,
    subscribersDelta: 614,
    avgViewPct: 81.2,
    likes: 12940,
    thumbGradient: ["#38bdf8", "#0c4a6e"],
    live48hViews: 18340,
    live60mViews: 448,
    live48hBars: [260, 310, 390, 440, 510, 480, 530, 620, 590, 510, 470, 520, 610, 580, 490, 440],
    live60mBars: [31, 38, 44, 39, 48, 52, 41, 46, 54, 49, 43, 51],
  },
  {
    id: "vid_dns_bug",
    title: "How One Line of Code Took Down Global DNS",
    format: "short",
    durationLabel: "0:38",
    publishedAt: "Dec 15, 2026",
    views: 112600,
    engagedViews: 89200,
    watchHours: 982,
    subscribersDelta: 428,
    avgViewPct: 79.8,
    likes: 9410,
    thumbGradient: ["#f97316", "#431407"],
    live48hViews: 11420,
    live60mViews: 284,
    live48hBars: [180, 210, 240, 290, 310, 270, 250, 300, 340, 290, 260, 280, 310, 270, 240, 220],
    live60mBars: [19, 24, 22, 28, 31, 27, 25, 29, 26, 24, 28, 32],
  },
  {
    id: "vid_oss_llm",
    title: "Inside Open-Source AI Models: Full Architecture Breakdown",
    format: "video",
    durationLabel: "10:40",
    publishedAt: "Dec 11, 2026",
    views: 92400,
    engagedViews: 74200,
    watchHours: 10061,
    subscribersDelta: 510,
    avgViewPct: 61.3,
    likes: 6420,
    thumbGradient: ["#10b981", "#064e3b"],
    live48hViews: 6840,
    live60mViews: 162,
    live48hBars: [110, 125, 140, 160, 155, 170, 185, 175, 160, 150, 145, 165, 180, 170, 150, 140],
    live60mBars: [12, 14, 15, 13, 18, 16, 14, 15, 17, 16, 14, 15],
  },
  {
    id: "vid_quantum_vpn",
    title: "How Quantum Encryption Breaks Today's VPNs",
    format: "short",
    durationLabel: "0:42",
    publishedAt: "Dec 08, 2026",
    views: 84900,
    engagedViews: 67100,
    watchHours: 786,
    subscribersDelta: 312,
    avgViewPct: 77.5,
    likes: 7240,
    thumbGradient: ["#ec4899", "#500724"],
    live48hViews: 4920,
    live60mViews: 118,
    live48hBars: [90, 102, 114, 108, 122, 134, 128, 115, 104, 118, 126, 119, 112, 108, 98, 94],
    live60mBars: [8, 11, 10, 12, 9, 13, 11, 10, 12, 11, 9, 10],
  },
];

function buildSeries(
  days: number,
  base: number,
  options?: { processingTail?: number; signed?: boolean; withFormats?: boolean }
): TimeSeriesPoint[] {
  const anchor = new Date("2026-12-22T12:00:00Z");
  const pointsCount = Math.min(days, 42);
  const stepDays = Math.max(1, Math.round(days / pointsCount));
  const out: TimeSeriesPoint[] = [];

  for (let i = pointsCount - 1; i >= 0; i--) {
    const d = new Date(anchor.getTime() - i * stepDays * 86400_000);
    const wave = Math.sin(i * 0.45) * 0.28 + Math.cos(i * 0.21) * 0.16;
    const raw = options?.signed
      ? Math.round(base * (0.35 + wave * 1.6))
      : Math.max(12, Math.round(base * (1 + wave)));

    const publishedCount = i % 6 === 2 ? (i % 12 === 2 ? 2 : 1) : 0;
    const publishedTitles = publishedCount
      ? VIDEOS.slice(0, publishedCount).map((v) => v.title)
      : undefined;

    out.push({
      date: d.toISOString().slice(0, 10),
      label: d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
      value: raw,
      publishedCount: publishedCount || undefined,
      publishedTitles,
      isProcessing: Boolean(options?.processingTail && i < options.processingTail),
      ...(options?.withFormats
        ? {
            shorts: Math.round(raw * 0.72),
            videos: Math.round(raw * 0.22),
            posts: Math.round(raw * 0.06),
          }
        : {}),
    });
  }
  return out;
}

function buildHourlyBars(count: number, base: number): HourlyBar[] {
  const out: HourlyBar[] = [];
  for (let i = 0; i < count; i++) {
    const hour = (i + 1) % 24;
    const next = (hour + 1) % 24;
    const fmt = (h: number) => `${h % 12 === 0 ? 12 : h % 12}:00 ${h < 12 ? "AM" : "PM"}`;
    const wave = 0.65 + 0.55 * Math.sin(i * 0.34) + 0.2 * Math.cos(i * 0.7);
    out.push({
      index: i,
      rangeLabel: count === 48 ? `Today, ${fmt(hour)} – ${fmt(next)}` : `${count - i} min ago`,
      views: Math.max(12, Math.round(base * wave)),
    });
  }
  return out;
}

function buildHeatmap(): HeatmapCell[] {
  const cells: HeatmapCell[] = [];
  for (let day = 0; day < 7; day++) {
    for (let hour = 0; hour < 24; hour++) {
      // Peak viewing hours: evenings 18..23 local time & weekend afternoons
      const isEvening = hour >= 18 && hour <= 23;
      const isAfternoon = hour >= 13 && hour <= 17;
      const isWeekend = day === 0 || day === 6;
      const isNight = hour >= 1 && hour <= 6;
      let level: 0 | 1 | 2 | 3 | 4 = 1;
      if (isNight) level = 0;
      else if (isEvening && (isWeekend || hour >= 19)) level = 4;
      else if (isEvening || (isAfternoon && isWeekend)) level = 3;
      else if (isAfternoon || hour === 12) level = 2;
      cells.push({ day, hour, level });
    }
  }
  return cells;
}

function sanitizeCsvCell(value: string | number): string {
  const str = String(value);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function createInsightsAdapter(): InsightsAdapter {
  const heatmap = buildHeatmap();

  return {
    getInsights(range: DateRangePreset): InsightsDataBundle {
      const meta = DATE_RANGE_META[range];
      const scale = meta.days / 28;

      const viewsSeries = buildSeries(meta.days, 21400, { withFormats: true });
      const totalViews = viewsSeries.reduce((s, p) => s + p.value, 0);
      const watchHours = Math.round(totalViews * 0.024);
      const subsDelta = Math.round(2840 * scale);

      const realtime48hBars = buildHourlyBars(48, 1380);
      const realtime60mBars = buildHourlyBars(60, 28);
      const realtime48hTotal = realtime48hBars.reduce((s, b) => s + b.views, 0);
      const realtime60mTotal = realtime60mBars.reduce((s, b) => s + b.views, 0);

      const monthlyAudienceSeries = buildSeries(28, 9400, { processingTail: 2 });
      const monthlyAudienceTotal = Math.round(monthlyAudienceSeries.reduce((s, p) => s + p.value, 0) * 0.82);

      const shortsSeries = buildSeries(meta.days, 15400);
      const shortsTotal = shortsSeries.reduce((s, p) => s + p.value, 0);
      const postsSeries = buildSeries(meta.days, 1920);
      const postsTotal = postsSeries.reduce((s, p) => s + p.value, 0);

      const watchBehavior = [
        { key: "new", label: "New viewers", pct: 46.2, color: "#ffffff" },
        { key: "casual", label: "Casual viewers", pct: 34.8, color: "#7e7bf6" },
        { key: "regular", label: "Regular viewers", pct: 19.0, color: "#c4b5fd" },
      ];

      const trafficSources = [
        { key: "shorts_feed", label: "Shorts feed", pct: 54.6, color: "#7e7bf6" },
        { key: "yt_search", label: "YouTube search", pct: 18.4, color: "#38bdf8" },
        { key: "browse", label: "Browse features", pct: 14.2, color: "#c4b5fd" },
        { key: "channel_pages", label: "Channel pages", pct: 7.5, color: "#ffffff" },
        { key: "other", label: "Other", pct: 5.3, color: "#525252" },
      ];

      const contentRows: AdvancedRow[] = VIDEOS.map((v) => ({
        id: v.id,
        label: v.title,
        durationLabel: v.durationLabel,
        publishDate: v.publishedAt,
        thumbGradient: v.thumbGradient,
        views: Math.round(v.views * scale),
        watchHours: Math.round(v.watchHours * scale),
        subscribers: Math.round(v.subscribersDelta * scale),
        impressions: Math.round(v.views * 1.45 * scale),
        ctrPct: Number((6.2 + (v.avgViewPct % 3)).toFixed(1)),
        live48hViews: v.live48hViews,
        live60mViews: v.live60mViews,
        live48hBars: v.live48hBars,
        live60mBars: v.live60mBars,
      }));

      const sourceRows: AdvancedRow[] = trafficSources.map((s) => ({
        id: s.key,
        label: s.label,
        views: Math.round((totalViews * s.pct) / 100),
        watchHours: Math.round((watchHours * s.pct) / 100),
        subscribers: Math.round((subsDelta * s.pct) / 100),
        impressions: Math.round((totalViews * 1.3 * s.pct) / 100),
        ctrPct: Number((5.4 + (s.pct % 4)).toFixed(1)),
      }));

      const geoRows: AdvancedRow[] = [
        { id: "in", label: "India", views: Math.round(totalViews * 0.34), watchHours: Math.round(watchHours * 0.31), subscribers: Math.round(subsDelta * 0.35), impressions: Math.round(totalViews * 0.45), ctrPct: 7.4 },
        { id: "us", label: "United States", views: Math.round(totalViews * 0.27), watchHours: Math.round(watchHours * 0.32), subscribers: Math.round(subsDelta * 0.29), impressions: Math.round(totalViews * 0.38), ctrPct: 8.1 },
        { id: "gb", label: "United Kingdom", views: Math.round(totalViews * 0.11), watchHours: Math.round(watchHours * 0.12), subscribers: Math.round(subsDelta * 0.1), impressions: Math.round(totalViews * 0.15), ctrPct: 7.2 },
        { id: "ca", label: "Canada", views: Math.round(totalViews * 0.08), watchHours: Math.round(watchHours * 0.09), subscribers: Math.round(subsDelta * 0.08), impressions: Math.round(totalViews * 0.11), ctrPct: 6.9 },
        { id: "de", label: "Germany", views: Math.round(totalViews * 0.06), watchHours: Math.round(watchHours * 0.06), subscribers: Math.round(subsDelta * 0.05), impressions: Math.round(totalViews * 0.08), ctrPct: 6.4 },
      ];

      const ageGenderRows: AdvancedRow[] = [
        { id: "18_24", label: "18–24 years", sublabel: "Male 76% · Female 24%", views: Math.round(totalViews * 0.44), watchHours: Math.round(watchHours * 0.42), subscribers: Math.round(subsDelta * 0.46), impressions: Math.round(totalViews * 0.52), ctrPct: 7.9 },
        { id: "25_34", label: "25–34 years", sublabel: "Male 72% · Female 28%", views: Math.round(totalViews * 0.34), watchHours: Math.round(watchHours * 0.37), subscribers: Math.round(subsDelta * 0.33), impressions: Math.round(totalViews * 0.41), ctrPct: 7.5 },
        { id: "13_17", label: "13–17 years", sublabel: "Male 81% · Female 19%", views: Math.round(totalViews * 0.12), watchHours: Math.round(watchHours * 0.1), subscribers: Math.round(subsDelta * 0.12), impressions: Math.round(totalViews * 0.16), ctrPct: 8.4 },
        { id: "35_44", label: "35–44 years", sublabel: "Male 69% · Female 31%", views: Math.round(totalViews * 0.07), watchHours: Math.round(watchHours * 0.08), subscribers: Math.round(subsDelta * 0.06), impressions: Math.round(totalViews * 0.09), ctrPct: 6.6 },
      ];

      const byReport: Record<AdvancedReportId, AdvancedRow[]> = {
        top_content_28d: contentRows,
        traffic_sources_28d: sourceRows,
        top_geographies_28d: geoRows,
        audience_age_gender: ageGenderRows,
        audience_size_growth: contentRows,
        audience_retention: contentRows,
        first_24h_performance: contentRows,
        realtime_performance: contentRows,
        live_subscriber_count: contentRows,
      };

      return {
        channel: {
          name: "Author Documentary",
          handle: "@Author-314",
          avatarInitials: "AD",
          totalSubscribers: 42814,
          timezone: "IST",
        },
        range,
        rangeLabel: meta.label,
        rangeDatesSubtitle: meta.subtitle,
        overview: {
          views: {
            value: totalViews,
            delta: Math.round(totalViews * 0.16),
            usualMin: Math.round(totalViews * 0.76),
            usualMax: Math.round(totalViews * 0.92),
          },
          watchTimeHours: {
            value: watchHours,
            delta: Math.round(watchHours * 0.12),
            usualMin: Math.round(watchHours * 0.8),
            usualMax: Math.round(watchHours * 0.94),
            unit: "hours",
          },
          subscribers: {
            value: subsDelta,
            delta: Math.round(subsDelta * 0.18),
            usualMin: Math.round(subsDelta * 0.72),
            usualMax: Math.round(subsDelta * 0.9),
            unit: "signed",
          },
          viewsSeries,
          realtime48hTotal,
          realtime48hBars,
          realtime60mTotal,
          realtime60mBars,
          watchedRightNow: VIDEOS.slice(0, 3),
          recentVideo: { ...VIDEOS[0], windowLabel: "First 2 days 4 hours" },
          topContent28d: VIDEOS.slice(0, 3),
          howViewersFind: trafficSources,
          monthlyAudienceTotal,
          monthlyAudienceSeries,
          watchBehavior,
          topDemographicsHeadline: "Male (74.2%) · 18–24 years (44.1%)",
          topDemographicsSub: "India (34%) and United States (27%) lead total views",
        },
        content: {
          allViewsSeries: viewsSeries,
          newViewersByFormat: [
            { key: "shorts", label: "Shorts", pct: 74, color: "#7e7bf6" },
            { key: "videos", label: "Videos", pct: 21, color: "#38bdf8" },
            { key: "posts", label: "Posts", pct: 5, color: "#ffffff" },
          ],
          regularViewersByFormat: [
            { key: "shorts", label: "Shorts", pct: 61, color: "#7e7bf6" },
            { key: "videos", label: "Videos", pct: 33, color: "#38bdf8" },
            { key: "posts", label: "Posts", pct: 6, color: "#ffffff" },
          ],
          subscribersByFormat: [
            { key: "shorts", label: "Shorts", pct: 79, color: "#7e7bf6" },
            { key: "videos", label: "Videos", pct: 18, color: "#38bdf8" },
            { key: "posts", label: "Posts", pct: 3, color: "#ffffff" },
          ],
          typicalViewsByFormat: [
            { label: "Shorts", views: 48200, color: "#7e7bf6" },
            { label: "Videos", views: 31400, color: "#38bdf8" },
            { label: "Posts", views: 6800, color: "#ffffff" },
          ],
          viewersAcrossFormatsEnoughData: false,
          trafficSources,
          shorts: {
            views: {
              value: shortsTotal,
              delta: Math.round(shortsTotal * 0.21),
              usualMin: Math.round(shortsTotal * 0.72),
              usualMax: Math.round(shortsTotal * 0.89),
            },
            viewsSeries: shortsSeries,
            engagedViews: {
              value: Math.round(shortsTotal * 0.79),
              delta: Math.round(shortsTotal * 0.14),
              usualMin: Math.round(shortsTotal * 0.62),
              usualMax: Math.round(shortsTotal * 0.74),
              spark: buildSeries(14, 12100),
            },
            likes: {
              value: Math.round(shortsTotal * 0.082),
              delta: Math.round(shortsTotal * 0.015),
              usualMin: Math.round(shortsTotal * 0.061),
              usualMax: Math.round(shortsTotal * 0.076),
              spark: buildSeries(14, 1420),
            },
            subscribers: {
              value: Math.round(subsDelta * 0.79),
              delta: Math.round(subsDelta * 0.16),
              usualMin: Math.round(subsDelta * 0.58),
              usualMax: Math.round(subsDelta * 0.72),
              unit: "signed",
              spark: buildSeries(14, 84),
            },
            stayedVsSwiped: [
              { key: "stayed", label: "Stayed to watch", pct: 78.6, color: "#7e7bf6" },
              { key: "swiped", label: "Swiped away", pct: 21.4, color: "#525252" },
            ],
            discoveryByFilter: {
              overall: trafficSources,
              external: [
                { key: "whatsapp", label: "WhatsApp", pct: 41.2, color: "#7e7bf6" },
                { key: "instagram", label: "Instagram", pct: 26.8, color: "#38bdf8" },
                { key: "google", label: "Google Search", pct: 19.4, color: "#c4b5fd" },
                { key: "other_ext", label: "Other external", pct: 12.6, color: "#525252" },
              ],
              youtube_search: [
                { key: "q1", label: "ai agents explained", pct: 34.5, color: "#7e7bf6" },
                { key: "q2", label: "gpu cluster architecture", pct: 27.1, color: "#38bdf8" },
                { key: "q3", label: "dns outage breakdown", pct: 21.8, color: "#c4b5fd" },
                { key: "q4", label: "quantum encryption vpn", pct: 16.6, color: "#ffffff" },
              ],
              suggested: [
                { key: "s1", label: "How Nvidia Builds AI Supercomputers", pct: 38.0, color: "#7e7bf6" },
                { key: "s2", label: "Inside OpenAI Infrastructure", pct: 31.4, color: "#38bdf8" },
                { key: "s3", label: "Why Rust Is Replacing C++", pct: 30.6, color: "#c4b5fd" },
              ],
            },
            topShorts: VIDEOS.filter((v) => v.format === "short").concat([VIDEOS[3]]).slice(0, 5),
          },
          posts: {
            impressions: {
              value: postsTotal,
              delta: Math.round(postsTotal * 0.09),
              usualMin: Math.round(postsTotal * 0.82),
              usualMax: Math.round(postsTotal * 0.96),
            },
            impressionsSeries: postsSeries,
            likes: {
              value: Math.round(postsTotal * 0.094),
              delta: Math.round(postsTotal * 0.011),
              usualMin: Math.round(postsTotal * 0.075),
              usualMax: Math.round(postsTotal * 0.09),
              spark: buildSeries(14, 180),
            },
            subscribers: {
              value: Math.round(subsDelta * 0.04),
              delta: 12,
              usualMin: Math.round(subsDelta * 0.02),
              usualMax: Math.round(subsDelta * 0.035),
              unit: "signed",
              spark: buildSeries(14, 6),
            },
            topPosts: [],
          },
        },
        audience: {
          monthlyAudienceTotal,
          monthlyAudienceSeries,
          subscribersDelta: {
            value: subsDelta,
            delta: Math.round(subsDelta * 0.18),
            usualMin: Math.round(subsDelta * 0.72),
            usualMax: Math.round(subsDelta * 0.9),
            unit: "signed",
          },
          subscribersSeries: buildSeries(meta.days, 110, { signed: true }),
          watchBehavior,
          popularByBehavior: {
            new: VIDEOS,
            casual: [VIDEOS[1], VIDEOS[0], VIDEOS[3], VIDEOS[2], VIDEOS[4]],
            regular: [VIDEOS[3], VIDEOS[0], VIDEOS[4], VIDEOS[1], VIDEOS[2]],
          },
          growingAudienceEnoughData: false,
          subtitleLanguages: [
            { key: "none", label: "No subtitles/CC", pct: 76.4, color: "#7e7bf6" },
            { key: "en", label: "English (auto-generated)", pct: 16.8, color: "#38bdf8" },
            { key: "hi", label: "Hindi", pct: 6.8, color: "#c4b5fd" },
          ],
          activeHoursHeatmap: heatmap,
          notificationsEnoughData: false,
          deviceTypes: [
            { key: "mobile", label: "Mobile phone", pct: 71.4, color: "#7e7bf6" },
            { key: "computer", label: "Computer", pct: 16.2, color: "#38bdf8" },
            { key: "tv", label: "TV", pct: 8.6, color: "#c4b5fd", note: "Co-view rate 1.4x" },
            { key: "tablet", label: "Tablet", pct: 3.8, color: "#ffffff" },
          ],
          watchTimeFromSubscribers: [
            { key: "not_sub", label: "Not subscribed", pct: 68.4, color: "#7e7bf6" },
            { key: "sub", label: "Subscribed", pct: 31.6, color: "#c4b5fd" },
          ],
          geographies: [
            { key: "in", label: "India", pct: 34.2, color: "#7e7bf6" },
            { key: "us", label: "United States", pct: 27.1, color: "#7e7bf6" },
            { key: "gb", label: "United Kingdom", pct: 11.4, color: "#7e7bf6" },
            { key: "ca", label: "Canada", pct: 8.2, color: "#7e7bf6" },
            { key: "de", label: "Germany", pct: 6.1, color: "#7e7bf6" },
          ],
          ageBrackets: {
            all: [
              { key: "13_17", label: "13–17 years", pct: 11.8, color: "#7e7bf6" },
              { key: "18_24", label: "18–24 years", pct: 44.1, color: "#7e7bf6" },
              { key: "25_34", label: "25–34 years", pct: 33.6, color: "#7e7bf6" },
              { key: "35_44", label: "35–44 years", pct: 6.9, color: "#7e7bf6" },
              { key: "45_54", label: "45–54 years", pct: 2.3, color: "#7e7bf6" },
              { key: "55_64", label: "55–64 years", pct: 0.9, color: "#7e7bf6" },
              { key: "65_plus", label: "65+ years", pct: 0.4, color: "#7e7bf6" },
            ],
            shorts: [
              { key: "13_17", label: "13–17 years", pct: 15.2, color: "#7e7bf6" },
              { key: "18_24", label: "18–24 years", pct: 48.4, color: "#7e7bf6" },
              { key: "25_34", label: "25–34 years", pct: 28.9, color: "#7e7bf6" },
              { key: "35_44", label: "35–44 years", pct: 5.1, color: "#7e7bf6" },
              { key: "45_54", label: "45–54 years", pct: 1.5, color: "#7e7bf6" },
              { key: "55_64", label: "55–64 years", pct: 0.6, color: "#7e7bf6" },
              { key: "65_plus", label: "65+ years", pct: 0.3, color: "#7e7bf6" },
            ],
          },
          genderSplit: {
            all: [
              { key: "male", label: "Male", pct: 74.2, color: "#7e7bf6" },
              { key: "female", label: "Female", pct: 25.1, color: "#38bdf8" },
              { key: "user", label: "User specified", pct: 0.7, color: "#ffffff" },
            ],
            shorts: [
              { key: "male", label: "Male", pct: 76.8, color: "#7e7bf6" },
              { key: "female", label: "Female", pct: 22.6, color: "#38bdf8" },
              { key: "user", label: "User specified", pct: 0.6, color: "#ffffff" },
            ],
          },
          channelsAudienceWatchesEnoughData: false,
          whatAudienceWatchesEnoughData: false,
        },
        advanced: {
          byReport,
          subscriberGrowth28d: buildSeries(28, 41200).map((p, idx) => ({
            ...p,
            value: 39800 + idx * 108 + ((idx * 17) % 45),
          })),
        },
      };
    },

    exportCsv(filename: string, headers: string[], rows: (string | number)[][]) {
      const csv = [
        headers.map(sanitizeCsvCell).join(","),
        ...rows.map((r) => r.map(sanitizeCsvCell).join(",")),
      ].join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    },
  };
}

export const defaultInsightsAdapter = createInsightsAdapter();
