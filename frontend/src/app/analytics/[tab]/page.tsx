import { notFound } from "next/navigation";
import { InsightsHub } from "@/components/insights/InsightsHub";
import type { InsightsTabKey } from "@/lib/insights/types";

const VALID_TABS = new Set<InsightsTabKey>([
  "hub_overview",
  "hub_content",
  "hub_audience",
]);

export default async function AnalyticsTabPage({
  params,
}: {
  params: Promise<{ tab: string }>;
}) {
  const { tab } = await params;
  if (!VALID_TABS.has(tab as InsightsTabKey)) {
    notFound();
  }
  return <InsightsHub activeTab={tab as InsightsTabKey} />;
}
