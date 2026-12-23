"use client";

import { fmtCompact } from "@/lib/api";
import { DateRangeControl } from "./DateRangeControl";
import { DeltaBadge } from "./DeltaBadge";
import { EmptyState } from "./EmptyState";
import { ProportionBar } from "./ProportionBar";
import { ProcessingClockHint, TimeSeriesChart } from "./TimeSeriesChart";
import type {
  AdvancedReportId,
  DateRangePreset,
  InsightsDataBundle,
} from "@/lib/insights/types";

interface AudienceTabProps {
  data: InsightsDataBundle;
  range: DateRangePreset;
  onRangeChange: (next: DateRangePreset) => void;
  onOpenAdvanced: (report: AdvancedReportId) => void;
}

export function AudienceTab({ data, range, onRangeChange, onOpenAdvanced }: AudienceTabProps) {
  const a = data.audience;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Audience growth</h2>
        <DateRangeControl
          value={range}
          onChange={onRangeChange}
          onOpenAdvanced={() => onOpenAdvanced("audience_size_growth")}
        />
      </div>

      <div className="studio-card p-5 space-y-4">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-xs text-slate-400">Net subscribers ({data.rangeLabel})</div>
            <div className="flex items-baseline gap-2.5 mt-1">
              <span className="text-3xl font-bold font-mono-num">
                {a.subscribersDelta.value >= 0 ? "+" : ""}
                {fmtCompact(a.subscribersDelta.value)}
              </span>
              <DeltaBadge metric={a.subscribersDelta} />
            </div>
          </div>
          <ProcessingClockHint days={2} />
        </div>
        <TimeSeriesChart
          data={a.subscribersSeries}
          height={220}
          ariaLabel="Net subscribers gained over time"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => onOpenAdvanced("top_geographies_28d")}
          className="studio-card-interactive p-5 text-left space-y-4"
        >
          <div>
            <div className="font-semibold text-sm">Top geographies</div>
            <div className="text-xs text-slate-400">Views • {data.rangeLabel}</div>
          </div>
          {a.geographies.length ? (
            <ProportionBar items={a.geographies} mode="rows" />
          ) : (
            <EmptyState />
          )}
        </button>

        <div className="studio-card p-5 space-y-4">
          <div>
            <div className="font-semibold text-sm">Device type</div>
            <div className="text-xs text-slate-400">Views • {data.rangeLabel}</div>
          </div>
          {a.deviceTypes.length ? <ProportionBar items={a.deviceTypes} /> : <EmptyState />}
        </div>
      </div>
    </div>
  );
}
