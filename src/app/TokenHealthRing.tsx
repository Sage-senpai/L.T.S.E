"use client";

import type { DimensionTrace } from "@/lib/scoreTraces";
import type { MarketHealth, DataConfidence } from "@/lib/headlineIndicators";

// Handoff v1.0 §10 "Token Health Ring": a segmented ring over the full
// 7-dimension framework, sized by each dimension's blueprint weight. LTSE
// only scores 2 of the 7 today (Liquidity Health, Security Integrity) — the
// other 5 render hatched/grey rather than a fabricated score, per the
// handoff's own "never convert missing data into zero, neutral, or a
// positive score" rule.
const RING_DIMENSIONS: { key: string; label: string; weight: number }[] = [
  { key: "liquidity", label: "Liquidity Health", weight: 0.2 },
  { key: "activity", label: "Market Activity", weight: 0.15 },
  { key: "security", label: "Security Integrity", weight: 0.15 },
  { key: "growth", label: "Growth Momentum", weight: 0.15 },
  { key: "holders", label: "Holder Distribution", weight: 0.15 },
  { key: "behavioural", label: "Behavioural Integrity", weight: 0.1 },
  { key: "sustainability", label: "Market Sustainability", weight: 0.1 },
];

function segmentColor(score: number | null): string {
  if (score == null) return "#a1a1aa"; // zinc-400, hatched/unimplemented
  if (score >= 70) return "#16a34a"; // green-600
  if (score >= 40) return "#d97706"; // amber-600
  return "#dc2626"; // red-600
}

const BADGE_CORNER_LABEL: Record<"green" | "yellow" | "red" | "grey", string> = {
  green: "Healthy",
  yellow: "Mixed",
  red: "High risk",
  grey: "Unassessed",
};

export function TokenHealthRing({
  marketHealth,
  dataConfidence,
  liquidityHealth,
  securityIntegrity,
  badge,
  priceChangePct24h,
}: {
  marketHealth: MarketHealth;
  dataConfidence: DataConfidence;
  liquidityHealth: DimensionTrace;
  securityIntegrity: DimensionTrace;
  badge: "green" | "yellow" | "red" | "grey";
  priceChangePct24h: number | null;
}) {
  const size = 160;
  const strokeWidth = 14;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const gapFraction = 0.015; // thin visual gap between segments

  const scoreByKey: Record<string, number | null> = {
    liquidity: liquidityHealth.score,
    security: securityIntegrity.score,
    activity: null,
    growth: null,
    holders: null,
    behavioural: null,
    sustainability: null,
  };
  const implementedByKey: Record<string, boolean> = {
    liquidity: true,
    security: true,
    activity: false,
    growth: false,
    holders: false,
    behavioural: false,
    sustainability: false,
  };

  let cumulative = 0;
  const segments = RING_DIMENSIONS.map((dim) => {
    const length = dim.weight * circumference * (1 - gapFraction);
    const offset = cumulative;
    cumulative += dim.weight * circumference;
    return {
      ...dim,
      length,
      offset,
      score: scoreByKey[dim.key],
      implemented: implementedByKey[dim.key],
    };
  });

  const trendArrow = priceChangePct24h == null ? "→" : priceChangePct24h >= 0 ? "↑" : "↓";
  const trendColor =
    priceChangePct24h == null ? "text-zinc-400" : priceChangePct24h >= 0 ? "text-green-600" : "text-red-600";

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div
        className="relative shrink-0"
        style={{ width: size, height: size }}
        role="img"
        aria-label={`Market Health ${marketHealth.score != null ? `${marketHealth.score.toFixed(0)}/100` : "unavailable"}, badge ${BADGE_CORNER_LABEL[badge]}, 2 of 7 dimensions scored`}
      >
        <svg aria-hidden="true" width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
            {segments.map((seg) => {
              const dash = seg.implemented
                ? `${seg.length} ${circumference - seg.length}`
                : // Hatched treatment for unimplemented dimensions: short dashes
                  // within the segment's own arc length, nothing scored.
                  `${seg.length / 12} ${seg.length / 20}`;
              return (
                <circle
                  key={seg.key}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke={segmentColor(seg.score)}
                  strokeWidth={strokeWidth}
                  strokeDasharray={dash}
                  strokeDashoffset={-seg.offset}
                  strokeOpacity={seg.implemented ? 1 : 0.45}
                >
                  <title>
                    {seg.label}: {seg.implemented ? `${seg.score?.toFixed(0) ?? "—"}/100` : "not yet implemented"}
                  </title>
                </circle>
              );
            })}
          </g>
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-semibold tabular-nums">
            {marketHealth.score != null ? marketHealth.score.toFixed(0) : "—"}
          </span>
          <span className="text-[10px] text-zinc-500">Market Health</span>
          <span className="mt-1 rounded bg-zinc-100 px-1.5 py-0.5 text-[9px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
            {BADGE_CORNER_LABEL[badge]}
          </span>
        </div>
      </div>
      <div className="flex flex-col items-center gap-1 text-center text-xs text-zinc-500 sm:items-start sm:text-left">
        <p>
          Confidence {dataConfidence.score.toFixed(0)}
          {dataConfidence.cappedByHistory ? " (capped — building history)" : ""}
        </p>
        <p>Coverage {Math.round(marketHealth.coverage * 100)}% of implemented weight</p>
        <p className={trendColor}>
          {trendArrow} {priceChangePct24h != null ? `${Math.abs(priceChangePct24h).toFixed(1)}% · 24h price` : "price trend tracking started"}
        </p>
        <p className="text-zinc-400">2 of 7 dimensions scored — rest shown hatched</p>
      </div>
    </div>
  );
}
