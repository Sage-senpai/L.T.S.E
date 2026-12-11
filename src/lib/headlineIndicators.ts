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
