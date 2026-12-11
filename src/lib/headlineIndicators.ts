// Headline indicators — handoff v1.0 §8. Of the four specified indicators
// (Market Health, Growth Potential, Risk Exposure, Data Confidence) this only
// computes the two that are honestly derivable from the dimensions LTSE
// actually scores today (Liquidity Health, Security Integrity — see
// src/lib/scoreTraces.ts). Growth Potential and Risk Exposure require Growth
// Momentum, Holder Distribution and Behavioural Integrity, none of which
// LTSE collects evidence for yet. Per the handoff's own rule ("never convert
// missing data into zero, neutral, or a positive score"), those two are
// deliberately NOT fabricated here rather than shipped as a guess.

import type { DimensionTrace } from "./scoreTraces";

export const HEADLINE_RULES_VERSION = "v0.1";

// Blueprint v2.0 / handoff v1.0 §5 original cross-dimension weights.
const LIQUIDITY_HEALTH_WEIGHT = 0.2;
const SECURITY_INTEGRITY_WEIGHT = 0.15;

export interface MarketHealth {
  score: number | null; // 0-100, higher = healthier
  coverage: number; // 0-1, share of the two implemented dimensions' weight that was eligible
  rulesVersion: string;
}

/**
 * Market Health formula (handoff §8): weighted average of eligible dimension
 * scores, using original dimension weights re-normalised across dimensions
 * with sufficient evidence. Only Liquidity Health (20%) and Security
 * Integrity (15%) exist today; the other five dimensions are simply not in
 * the denominator, not silently scored as zero.
 */
export function buildMarketHealth(
  liquidityHealth: DimensionTrace,
  securityIntegrity: DimensionTrace,
): MarketHealth {
  const entries: { score: number; weight: number }[] = [];
  if (liquidityHealth.score != null) entries.push({ score: liquidityHealth.score, weight: LIQUIDITY_HEALTH_WEIGHT });
  if (securityIntegrity.score != null) entries.push({ score: securityIntegrity.score, weight: SECURITY_INTEGRITY_WEIGHT });

  const totalWeight = entries.reduce((s, e) => s + e.weight, 0);
  const totalOriginalWeight = LIQUIDITY_HEALTH_WEIGHT + SECURITY_INTEGRITY_WEIGHT;

  return {
    score: totalWeight > 0 ? entries.reduce((s, e) => s + e.score * e.weight, 0) / totalWeight : null,
    coverage: totalWeight / totalOriginalWeight,
    rulesVersion: HEADLINE_RULES_VERSION,
  };
}

export interface DataConfidence {
  score: number; // 0-100, higher = stronger evidence
  cappedByHistory: boolean;
  factors: {
    dimensionCoverage: number; // average of the two dimensions' own parameter coverage
    freshnessPenalty: number;
    historyCapApplied: boolean;
  };
  rulesVersion: string;
}

const HISTORY_CONFIDENCE_CAP = 70; // handoff §15 initial hypothesis
const STALE_PENALTY = 20;
const UNAVAILABLE_PENALTY = 45;

/**
 * Data Confidence (handoff §8): a deterministic function of input coverage,
 * freshness and history depth — never LLM-generated, factors published here
 * rather than left opaque.
 */
export function buildDataConfidence(params: {
  liquidityHealth: DimensionTrace;
  securityIntegrity: DimensionTrace;
  isStale: boolean;
  isUnavailable: boolean;
  hasHistoryBaseline: boolean; // a real ~24h baseline exists (liquidity or price)
}): DataConfidence {
  const dimensionCoverage =
    (params.liquidityHealth.coverage + params.securityIntegrity.coverage) / 2;

  const freshnessPenalty = params.isUnavailable ? UNAVAILABLE_PENALTY : params.isStale ? STALE_PENALTY : 0;

  let score = Math.max(0, dimensionCoverage * 100 - freshnessPenalty);

  const historyCapApplied = !params.hasHistoryBaseline && score > HISTORY_CONFIDENCE_CAP;
  if (historyCapApplied) score = HISTORY_CONFIDENCE_CAP;

  return {
    score,
    cappedByHistory: historyCapApplied,
    factors: { dimensionCoverage, freshnessPenalty, historyCapApplied },
    rulesVersion: HEADLINE_RULES_VERSION,
  };
}

export interface HeadlineIndicators {
  marketHealth: MarketHealth;
  dataConfidence: DataConfidence;
}

export type Badge = "green" | "yellow" | "red" | "grey";

export interface WalletSummary {
  totalValueUsd: number | null;
  badgeCounts: Record<Badge, number>;
  // Value-weighted average of each holding's own Market Health — not a new
  // metric, just aggregating ones already computed per-token. Null when no
  // holding has both a priced value and a scored Market Health.
  valueWeightedMarketHealth: number | null;
  // Share of totalValueUsd held in tokens that actually have a scored
  // Market Health, so a wallet mostly in unscoreable tokens doesn't get a
  // falsely confident aggregate.
  coverageByValue: number;
  rulesVersion: string;
}

/**
 * Wallet-level rollup of the per-token headline indicators already computed
 * for each holding — handoff v1.0 §8 extended to the wallet view. Weighting
 * by USD value (not token count) so a handful of dust tokens with a bad
 * score can't swing the aggregate as much as the position actually worth
 * something.
 */
export function buildWalletSummary(
  holdings: { valueUsd: number | null; badge: Badge; headline?: HeadlineIndicators }[],
): WalletSummary {
  const badgeCounts: Record<Badge, number> = { green: 0, yellow: 0, red: 0, grey: 0 };
  let totalValueUsd: number | null = null;
  let weightedScoreSum = 0;
  let weightedWeightSum = 0;

  for (const h of holdings) {
    badgeCounts[h.badge]++;
    if (h.valueUsd != null) totalValueUsd = (totalValueUsd ?? 0) + h.valueUsd;

    const score = h.headline?.marketHealth.score;
    if (score != null && h.valueUsd != null && h.valueUsd > 0) {
      weightedScoreSum += score * h.valueUsd;
      weightedWeightSum += h.valueUsd;
    }
  }

  return {
    totalValueUsd,
    badgeCounts,
    valueWeightedMarketHealth: weightedWeightSum > 0 ? weightedScoreSum / weightedWeightSum : null,
    coverageByValue: totalValueUsd && totalValueUsd > 0 ? weightedWeightSum / totalValueUsd : 0,
    rulesVersion: HEADLINE_RULES_VERSION,
  };
}
