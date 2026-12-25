"use client";

import { useId, useState } from "react";
import { Clock } from "lucide-react";
import { fmtCompact } from "@/lib/api";
import type { TimeSeriesPoint } from "@/lib/insights/types";

export function ProcessingClockHint({ days = 2 }: { days?: number }) {
  return (
    <span
      className="relative group inline-flex items-center text-[var(--ui-subtle)] hover:text-[var(--ui-ink)]"
      tabIndex={0}
    >
      <Clock className="w-3.5 h-3.5" />
      <span
        role="tooltip"
        className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity absolute right-0 bottom-full mb-2 whitespace-nowrap rounded-md bg-[var(--ui-tint)] border border-[var(--ui-outline)] px-2.5 py-1.5 text-[11px] text-[var(--ui-strong)] shadow-xl z-30"
      >
        {days} days of data still processing
      </span>
    </span>
  );
}

export function TimeSeriesChart({
  data,
  height = 190,
  color = "var(--ui-ink)",
  showPublishBadges = false,
  showMultiFormat = false,
  compact = false,
  signed = false,
  ariaLabel = "Time series chart",
}: {
  data: TimeSeriesPoint[];
  height?: number;
  color?: string;
  showPublishBadges?: boolean;
  showMultiFormat?: boolean;
  compact?: boolean;
  signed?: boolean;
  ariaLabel?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const [hoverPublishIdx, setHoverPublishIdx] = useState<number | null>(null);

  if (data.length === 0) return null;

  const width = compact ? 220 : 680;
  const padTop = compact ? 8 : 16;
  const padBottom = compact ? 10 : showPublishBadges ? 34 : 24;
  const padLeft = 8;
  const padRight = compact ? 38 : 54;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const allVals = data.flatMap((d) =>
    showMultiFormat
      ? [d.value, d.shorts ?? 0, d.videos ?? 0, d.posts ?? 0]
      : [d.value],
  );
  const minVal = signed ? Math.min(0, ...allVals) : 0;
  const maxVal = Math.max(1, ...allVals);
  const span = Math.max(1, maxVal - minVal);

  const xOf = (i: number) =>
    data.length === 1
      ? padLeft + plotW / 2
      : padLeft + (i / (data.length - 1)) * plotW;
  const yOf = (v: number) => padTop + plotH - ((v - minVal) / span) * plotH;

  const toPath = (selector: (d: TimeSeriesPoint) => number) =>
    data
      .map(
        (d, i) =>
          `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(selector(d)).toFixed(1)}`,
      )
      .join(" ");

  const ticks = compact
    ? [maxVal, minVal]
    : signed
      ? [maxVal, 0, minVal]
      : [maxVal, Math.round(maxVal / 2), 0];

  const firstProcessingIdx = data.findIndex((d) => d.isProcessing);
  const processingX =
    firstProcessingIdx >= 0 ? xOf(Math.max(0, firstProcessingIdx - 1)) : null;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    setActiveIdx((prev) => {
      if (prev === null) return data.length - 1;
      return e.key === "ArrowLeft"
        ? Math.max(0, prev - 1)
        : Math.min(data.length - 1, prev + 1);
    });
  };

  const activePoint = activeIdx !== null ? data[activeIdx] : null;
  const pubPoint = hoverPublishIdx !== null ? data[hoverPublishIdx] : null;

  return (
    <div
      tabIndex={compact ? -1 : 0}
      role="img"
      aria-label={ariaLabel}
      onKeyDown={handleKeyDown}
      onMouseLeave={() => {
        setActiveIdx(null);
        setHoverPublishIdx(null);
      }}
      className="relative w-full select-none outline-none focus-visible:ring-1 focus-visible:ring-[var(--ui-ink)] rounded-lg"
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible"
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const relX = ((e.clientX - rect.left) / rect.width) * width;
          const clamped = Math.max(padLeft, Math.min(padLeft + plotW, relX));
          const ratio = (clamped - padLeft) / plotW;
          setActiveIdx(Math.round(ratio * (data.length - 1)));
        }}
      >
        <defs>
          <pattern
            id={`hatch-${uid}`}
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="6"
              stroke="rgba(255,255,255,0.14)"
              strokeWidth="1.5"
            />
          </pattern>
        </defs>

        {ticks.map((t, i) => {
          const y = yOf(t);
          return (
            <g key={i}>
              <line
                x1={padLeft}
                y1={y}
                x2={padLeft + plotW}
                y2={y}
                stroke="var(--ui-border)"
                strokeWidth="1"
              />
              <text
                x={width - 4}
                y={y + 3}
                textAnchor="end"
                fill="var(--ui-subtle)"
                fontSize={compact ? 9 : 10}
                className="tabular-nums"
              >
                {t < 0 ? `-${fmtCompact(Math.abs(t))}` : fmtCompact(t)}
              </text>
            </g>
          );
        })}

        {processingX !== null && (
          <rect
            x={processingX}
            y={padTop}
            width={padLeft + plotW - processingX}
            height={plotH}
            fill={`url(#hatch-${uid})`}
          />
        )}

        {showMultiFormat ? (
          <>
            <path
              d={toPath((d) => d.shorts ?? 0)}
              fill="none"
              stroke="var(--ui-ink)"
              strokeWidth="2.2"
            />
            <path
              d={toPath((d) => d.videos ?? 0)}
              fill="none"
              stroke="#38bdf8"
              strokeWidth="2"
            />
            <path
              d={toPath((d) => d.posts ?? 0)}
              fill="none"
              stroke="var(--ui-muted)"
              strokeWidth="1.6"
              strokeDasharray="3 3"
            />
          </>
        ) : (
          <path
            d={toPath((d) => d.value)}
            fill="none"
            stroke={color}
            strokeWidth={compact ? 1.8 : 2.2}
          />
        )}

        {activeIdx !== null && activePoint && (
          <g>
            <line
              x1={xOf(activeIdx)}
              y1={padTop}
              x2={xOf(activeIdx)}
              y2={padTop + plotH}
              stroke="var(--ui-outline)"
              strokeDasharray="3 3"
            />
            <circle
              cx={xOf(activeIdx)}
              cy={yOf(activePoint.value)}
              r={compact ? 3 : 4}
              fill={color}
              stroke="var(--ui-bg)"
              strokeWidth="2"
            />
          </g>
        )}

        {showPublishBadges &&
          !compact &&
          data.map((d, i) =>
            d.publishedCount ? (
              <g
                key={d.date}
                transform={`translate(${xOf(i) - 8}, ${padTop + plotH + 4})`}
                className="cursor-pointer"
                onMouseEnter={() => setHoverPublishIdx(i)}
                onMouseLeave={() => setHoverPublishIdx(null)}
              >
                <rect
                  width="16"
                  height="14"
                  rx="3"
                  fill="var(--ui-tint)"
                  stroke="var(--ui-outline)"
                />
                <text
                  x="8"
                  y="10.5"
                  textAnchor="middle"
                  fill="var(--ui-ink)"
                  fontSize="9"
                  fontWeight="600"
                >
                  {d.publishedCount}
                </text>
              </g>
            ) : null,
          )}

        {!compact && (
          <>
            <text
              x={padLeft}
              y={height - 4}
              fill="var(--ui-subtle)"
              fontSize="10"
            >
              {data[0].label}
            </text>
            <text
              x={padLeft + plotW}
              y={height - 4}
              textAnchor="end"
              fill="var(--ui-subtle)"
              fontSize="10"
            >
              {data[data.length - 1].label}
            </text>
          </>
        )}
      </svg>

      {activePoint && activeIdx !== null && !compact && (
        <div
          className="pointer-events-none absolute top-2 z-20 rounded-lg bg-[var(--ui-tint)] border border-[var(--ui-outline)] px-3 py-2 text-xs shadow-xl"
          style={{
            left: `${Math.min(72, Math.max(4, (activeIdx / Math.max(1, data.length - 1)) * 78))}%`,
          }}
        >
          <div className="text-[var(--ui-muted)] text-[11px]">
            {activePoint.label}
          </div>
          {showMultiFormat ? (
            <div className="mt-1 space-y-0.5 tabular-nums">
              <div className="text-[var(--ui-ink)]">
                Shorts: {(activePoint.shorts ?? 0).toLocaleString()}
              </div>
              <div className="text-[#38bdf8]">
                Videos: {(activePoint.videos ?? 0).toLocaleString()}
              </div>
              <div className="text-[var(--ui-muted)]">
                Posts: {(activePoint.posts ?? 0).toLocaleString()}
              </div>
            </div>
          ) : (
            <div className="font-semibold text-sm tabular-nums text-[var(--ui-ink)] mt-0.5">
              {activePoint.value.toLocaleString()}
              {activePoint.isProcessing && (
                <span className="ml-1.5 text-[10px] font-normal text-[var(--ui-muted)]">
                  (processing)
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {pubPoint && hoverPublishIdx !== null && (
        <div className="pointer-events-none absolute bottom-10 left-1/2 -translate-x-1/2 z-30 rounded-lg bg-[var(--ui-tint)] border border-[var(--ui-outline)] px-3 py-2 text-xs shadow-xl max-w-xs">
          <div className="font-medium text-[var(--ui-ink)]">
            {pubPoint.publishedCount} published on {pubPoint.label}
          </div>
          {pubPoint.publishedTitles?.map((t, idx) => (
            <div key={idx} className="text-[var(--ui-muted)] truncate mt-0.5">
              • {t}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
