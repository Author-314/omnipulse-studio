"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { defaultInsightsAdapter } from "@/lib/insights/adapter";
import type { AdvancedReportId, DateRangePreset, InsightsTabKey } from "@/lib/insights/types";
import { AdvancedModeOverlay } from "./AdvancedModeOverlay";
import { AudienceTab } from "./AudienceTab";
import { ContentTab } from "./ContentTab";
import { OverviewTab } from "./OverviewTab";

const TABS: { key: InsightsTabKey; label: string }[] = [
  { key: "hub_overview", label: "Overview" },
  { key: "hub_content", label: "Content" },
  { key: "hub_audience", label: "Audience" },
];

export function InsightsHub({ activeTab }: { activeTab: InsightsTabKey }) {
  const router = useRouter();

  const [range, setRange] = useState<DateRangePreset>("28d");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [advancedReport, setAdvancedReport] = useState<AdvancedReportId>("top_content_28d");
  const [live48hOffset, setLive48hOffset] = useState(0);
  const [liveSubOffset, setLiveSubOffset] = useState(0);

  const data = useMemo(() => defaultInsightsAdapter.getInsights(range), [range]);

  useEffect(() => {
    const id = setInterval(() => {
      setLive48hOffset((v) => v + 3);
      setLiveSubOffset((v) => v + 1);
    }, 6000);
    return () => clearInterval(id);
  }, []);

  const handleOpenAdvanced = (report: AdvancedReportId = "top_content_28d") => {
    setAdvancedReport(report);
    setAdvancedOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-white/10 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Channel insights</h1>
            <p className="text-xs text-neutral-400 mt-0.5">
              {data.channel.name} · {data.channel.handle}
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleOpenAdvanced("top_content_28d")}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium bg-[#1f1f1f] border border-white/15 text-white hover:bg-[#2f2f2f] hover:border-white/25 transition"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#b8b6ff]" />
            Advanced mode
          </button>
        </div>

        <nav aria-label="Channel insights sections" className="flex items-center gap-6 overflow-x-auto">
          {TABS.map((t) => {
            const active = t.key === activeTab;
            return (
              <Link
                key={t.key}
                href={`/analytics/${t.key}`}
                className={`pb-3 text-sm font-medium whitespace-nowrap border-b-2 transition ${
                  active
                    ? "border-[#7e7bf6] text-white"
                    : "border-transparent text-neutral-400 hover:text-white"
                }`}
              >
                {t.label}
              </Link>
            );
          })}
        </nav>
      </div>

      {activeTab === "hub_overview" && (
        <OverviewTab
          data={data}
          live48hOffset={live48hOffset}
          liveSubOffset={liveSubOffset}
          range={range}
          onRangeChange={setRange}
          onOpenAdvanced={handleOpenAdvanced}
          onNavigateTab={(tab) => router.push(`/analytics/${tab}`)}
        />
      )}

      {activeTab === "hub_content" && (
        <ContentTab
          data={data}
          range={range}
          onRangeChange={setRange}
          onOpenAdvanced={handleOpenAdvanced}
        />
      )}

      {activeTab === "hub_audience" && (
        <AudienceTab
          data={data}
          range={range}
          onRangeChange={setRange}
          onOpenAdvanced={handleOpenAdvanced}
        />
      )}

      <AdvancedModeOverlay
        open={advancedOpen}
        reportId={advancedReport}
        onReportChange={setAdvancedReport}
        range={range}
        onRangeChange={setRange}
        data={data}
        live48hOffset={live48hOffset}
        liveSubOffset={liveSubOffset}
        onClose={() => setAdvancedOpen(false)}
      />
    </div>
  );
}
