"use client";

import { BarChart2 } from "lucide-react";

export function EmptyState({ message = "Not enough data" }: { message?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-8 px-4 text-center rounded-xl bg-white/[0.02] border border-dashed border-white/10">
      <BarChart2 className="w-6 h-6 text-neutral-600 mb-2" />
      <div className="text-xs font-medium text-neutral-400">{message}</div>
    </div>
  );
}
