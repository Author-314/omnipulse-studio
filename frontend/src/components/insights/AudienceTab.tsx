"use client";

import { useState } from "react";
import { fmtCompact } from "@/lib/api";
import { DateRangeControl } from "./DateRangeControl";
import { DeltaBadge } from "./DeltaBadge";
import { EmptyState } from "./EmptyState";
import { ProportionBar } from "./ProportionBar";
import { ProcessingClockHint, TimeSeriesChart } from "./TimeSeriesChart";
import type {
  AdvancedReportId,
  AudienceBehaviorFilter,
  DateRangePreset,
  InsightsDataBundle,
} from "@/lib/insights/types";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const LEVEL_LABELS = ["Very few", "Few", "Some", "Many", "Most"];
const LEVEL_OPACITY = [0.12, 0.28, 0.5, 0.74, 1];

export function AudienceTab({
  data,
  range,
  onRangeChange,
  onOpenAdvanced,
}: {
  data: InsightsDataBundle;
  range: DateRangePreset;
  onRangeChange: (next: DateRangePreset) => void;
  onOpenAdvanced: (report: AdvancedReportId) => void;
}) {
  const [behaviorFilter, setBehaviorFilter] = useState<AudienceBehaviorFilter>("new");
  const [ageFormat, setAgeFormat] = useState<"all" | "shorts">("all");
  const [genderFormat, setGenderFormat] = useState<"all" | "shorts">("all");
  const [hoveredCell, setHoveredCell] = useState<string | null>(null);
  const a = data.audience;

  const formatHour = (h: number) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "AM" : "PM"}`;

  return (
    <div className="space-y-8">
      {/* Key metrics */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Key metrics</h2>
          <DateRangeControl
            value={range}
            onChange={onRangeChange}
            onOpenAdvanced={() => onOpenAdvanced("audience_size_growth")}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="studio-card p-5 space-y-3">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-sm font-medium text-neutral-300">Monthly audience</div>
                <div className="text-2xl font-bold tabular-nums mt-1">{fmtCompact(a.monthlyAudienceTotal)}</div>
              </div>
              <ProcessingClockHint days={2} />
            </div>
            <TimeSeriesChart data={a.monthlyAudienceSeries} height={180} ariaLabel="Monthly audience chart" />
          </div>

          <div className="studio-card p-5 space-y-3">
            <div>
              <div className="text-sm font-medium text-neutral-300">Subscribers</div>
              <div className="flex items-baseline gap-2.5 mt-1">
                <span className="text-2xl font-bold tabular-nums">
                  {a.subscribersDelta.value >= 0 ? "+" : ""}
                  {fmtCompact(a.subscribersDelta.value)}
                </span>
                <DeltaBadge metric={a.subscribersDelta} />
              </div>
            </div>
            <TimeSeriesChart
              data={a.subscribersSeries}
              height={180}
              signed
              showPublishBadges
              ariaLabel="Subscribers daily change chart"
            />
          </div>
        </div>
      </section>

      {/* Watch behavior 3-col grid */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Watch behavior</h2>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="studio-card p-5 space-y-4">
            <div>
              <div className="font-semibold text-sm">Audience by watch behavior</div>
              <div className="text-xs text-neutral-400">Monthly audience</div>
            </div>
            <ProportionBar items={a.watchBehavior} />
          </div>

          <div className="studio-card p-5 space-y-3">
            <div>
              <div className="font-semibold text-sm">Popular with different audiences</div>
              <div className="text-xs text-neutral-400">Views • Last 28 days</div>
            </div>
            <div className="flex gap-1.5">
              {(["new", "casual", "regular"] as AudienceBehaviorFilter[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setBehaviorFilter(k)}
                  className={`px-3 py-1 rounded-full text-xs capitalize font-medium ${
                    behaviorFilter === k ? "bg-white text-black" : "bg-[#2a2a2a] text-neutral-300 hover:bg-[#353535]"
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
            <div className="space-y-2">
              {a.popularByBehavior[behaviorFilter].map((v) => (
                <div key={v.id} className="flex items-center gap-2.5 text-xs">
                  <div
                    className="h-7 w-12 rounded shrink-0"
                    style={{ background: `linear-gradient(135deg, ${v.thumbGradient[0]}, ${v.thumbGradient[1]})` }}
                  />
                  <span className="flex-1 truncate text-neutral-200">{v.title}</span>
                  <span className="tabular-nums text-neutral-300">{fmtCompact(v.views)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="studio-card p-5 space-y-3">
            <div>
              <div className="font-semibold text-sm">Videos growing your audience</div>
              <div className="text-xs text-neutral-400">New viewers who returned • Last 90 days</div>
            </div>
            {a.growingAudienceEnoughData ? <div /> : <EmptyState />}
          </div>

          <div className="studio-card p-5 space-y-4">
            <div>
              <div className="font-semibold text-sm">Top subtitle/CC languages</div>
              <div className="text-xs text-neutral-400">Views • Last 28 days</div>
            </div>
            <ProportionBar items={a.subtitleLanguages} mode="rows" />
          </div>

          {/* 7x24 Heatmap */}
          <div className="studio-card p-5 space-y-3 lg:col-span-2">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="font-semibold text-sm">When your viewers are on YouTube</div>
                <div className="text-xs text-neutral-400">
                  Your local time ({data.channel.timezone}) • Last 28 days
                </div>
              </div>
              {hoveredCell && <span className="text-xs text-[#b8b6ff] font-medium">{hoveredCell}</span>}
            </div>

            <div className="overflow-x-auto">
              <div className="min-w-[420px]">
                <div className="grid grid-cols-[44px_repeat(7,1fr)] gap-1 text-[11px] text-neutral-400 mb-1.5 text-center">
                  <span />
                  {DAYS.map((d) => (
                    <span key={d}>{d}</span>
                  ))}
                </div>
                <div className="space-y-[3px]">
                  {[0, 3, 6, 9, 12, 15, 18, 21].map((baseHour) => (
                    <div key={baseHour} className="grid grid-cols-[44px_repeat(7,1fr)] gap-1 items-center">
                      <span className="text-[10px] text-neutral-400 tabular-nums">{formatHour(baseHour)}</span>
                      {DAYS.map((dayName, dayIdx) => {
                        const cell = a.activeHoursHeatmap.find((c) => c.day === dayIdx && c.hour === baseHour);
                        const level = cell?.level ?? 0;
                        const label = `${dayName} ${formatHour(baseHour)}: ${LEVEL_LABELS[level]} viewers`;
                        return (
                          <button
                            key={dayName}
                            type="button"
                            aria-label={label}
                            title={label}
                            onMouseEnter={() => setHoveredCell(label)}
                            onFocus={() => setHoveredCell(label)}
                            onMouseLeave={() => setHoveredCell(null)}
                            className="h-4 rounded-[3px] transition-transform hover:scale-105"
                            style={{ background: `rgba(126, 123, 246, ${LEVEL_OPACITY[level]})` }}
                          />
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10 text-[11px] text-neutral-400">
              <div className="flex items-center gap-1.5">
                <span>Very few</span>
                {LEVEL_OPACITY.map((op, i) => (
                  <span
                    key={i}
                    title={LEVEL_LABELS[i]}
                    className="h-2.5 w-4 rounded-[2px]"
                    style={{ background: `rgba(126, 123, 246, ${op})` }}
                  />
                ))}
                <span>Most</span>
              </div>
              <div>
                Publish time is not known to directly affect the long-term performance of a video.{" "}
                <button
                  type="button"
                  onClick={() => onOpenAdvanced("audience_size_growth")}
                  className="text-sky-400 hover:underline"
                >
                  Learn more
                </button>
              </div>
            </div>
          </div>

          <div className="studio-card p-5 space-y-3">
            <div>
              <div className="font-semibold text-sm">Subscribers with notifications</div>
              <div className="text-xs text-neutral-400">Channel notifications</div>
            </div>
            {a.notificationsEnoughData ? <div /> : <EmptyState />}
          </div>

          <div className="studio-card p-5 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="font-semibold text-sm">Device type</div>
                <div className="text-xs text-neutral-400">Watch time (hours) • Last 28 days</div>
              </div>
              <ProcessingClockHint days={2} />
            </div>
            <span className="inline-block px-3 py-1 rounded-full bg-white text-black text-[11px] font-medium">All</span>
            <ProportionBar items={a.deviceTypes} />
          </div>

          <div className="studio-card p-5 space-y-4">
            <div>
              <div className="font-semibold text-sm">Watch time from subscribers</div>
              <div className="text-xs text-neutral-400">Watch time (hours) • Last 28 days</div>
            </div>
            <ProportionBar items={a.watchTimeFromSubscribers} />
          </div>
        </div>
      </section>

      {/* Demographics 3-col row */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Demographics</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => onOpenAdvanced("top_geographies_28d")}
            className="studio-card-interactive p-5 text-left space-y-4"
          >
            <div>
              <div className="font-semibold text-sm">Top geographies</div>
              <div className="text-xs text-neutral-400">Views • Last 28 days</div>
            </div>
            <span className="inline-block px-3 py-1 rounded-full bg-white text-black text-[11px] font-medium">All</span>
            <ProportionBar items={a.geographies} mode="rows" />
          </button>

          <div className="studio-card p-5 space-y-4">
            <div>
              <div className="font-semibold text-sm">Age</div>
              <div className="text-xs text-neutral-400">Views • Last 28 days</div>
            </div>
            <div className="flex gap-1.5">
              {(["all", "shorts"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setAgeFormat(k)}
                  className={`px-3 py-1 rounded-full text-[11px] capitalize font-medium ${
                    ageFormat === k ? "bg-white text-black" : "bg-[#2a2a2a] text-neutral-300"
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
            <ProportionBar items={a.ageBrackets[ageFormat]} mode="rows" />
          </div>

          <div className="studio-card p-5 space-y-4">
            <div>
              <div className="font-semibold text-sm">Gender</div>
              <div className="text-xs text-neutral-400">Views • Last 28 days</div>
            </div>
            <div className="flex gap-1.5">
              {(["all", "shorts"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setGenderFormat(k)}
                  className={`px-3 py-1 rounded-full text-[11px] capitalize font-medium ${
                    genderFormat === k ? "bg-white text-black" : "bg-[#2a2a2a] text-neutral-300"
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
            <ProportionBar items={a.genderSplit[genderFormat]} />
          </div>
        </div>
      </section>

      {/* Watch behavior on other channels */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Watch behavior on other channels</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="studio-card p-5 space-y-3">
            <div>
              <div className="font-semibold text-sm">Channels your audience watches</div>
              <div className="text-xs text-neutral-400">Last 28 days</div>
            </div>
            {a.channelsAudienceWatchesEnoughData ? <div /> : <EmptyState />}
          </div>
          <div className="studio-card p-5 space-y-3">
            <div>
              <div className="font-semibold text-sm">What your audience watches</div>
              <div className="text-xs text-neutral-400">Last 7 days</div>
            </div>
            {a.whatAudienceWatchesEnoughData ? <div /> : <EmptyState />}
          </div>
        </div>
      </section>
    </div>
  );
}
