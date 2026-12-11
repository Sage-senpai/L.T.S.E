// Parameter-level score traces — Unified Product & Engineering Handoff v1.0 §4/6/9:
// "A score without its inputs and calculation trace is not an acceptable
// production output." This formalizes the two dimensions LTSE currently has
// real evidence for (Liquidity Health, Security Integrity) into versioned,
// per-parameter traces. It does NOT introduce the handoff's other five
// dimensions (Market Activity, Growth Momentum, Holder Distribution,
// Behavioural Integrity, Market Sustainability) — those require data LTSE
// doesn't collect yet (per-window volume history, holder/account snapshots,
// wallet behaviour). Scoring values here are additive to resolveBadge()
// (src/lib/badge.ts), never a replacement: badge state still comes from the
// existing critical-flag resolver, not from these weighted scores.

export const SCORE_TRACE_RULES_VERSION = "v0.1";

export type Direction = "higher_better" | "higher_worse";

export interface ParameterTrace {
  id: string;
  label: string;
  observedValue: string; // human-readable, with units
  window: string | null;
  score: number | null; // 0-100, null when unavailable
  weight: number; // fraction of the dimension, 0-1
  contribution: number | null; // score * weight, in points out of 100; null when unavailable
  direction: Direction;
  available: boolean;
  ruleId: string;
  explanation: string;
}

export interface DimensionTrace {
  dimension: "liquidity_health" | "security_integrity";
  label: string;
  score: number | null; // weighted average over available parameters, renormalized
  coverage: number; // 0-1, share of this dimension's weight that had sufficient input
  rulesVersion: string;
  parameters: ParameterTrace[];
}

function aggregate(
  dimension: DimensionTrace["dimension"],
  label: string,
  parameters: ParameterTrace[],
): DimensionTrace {
  const availableWeight = parameters.filter((p) => p.available).reduce((s, p) => s + p.weight, 0);
  const availableContribution = parameters
    .filter((p) => p.available)
    .reduce((s, p) => s + (p.contribution ?? 0), 0);

  return {
    dimension,
    label,
    // Re-normalise within the dimension when a parameter is missing (handoff
    // §8/Appendix A) rather than scoring the gap as zero or neutral.
    score: availableWeight > 0 ? availableContribution / availableWeight : null,
    coverage: availableWeight,
    rulesVersion: SCORE_TRACE_RULES_VERSION,
    parameters,
  };
}

// Banded normalisation (handoff §6 "Market size / liquidity / volume" family).
// Thresholds are initial hypotheses, not validated coefficients — kept in one
// place, versioned, so they can be recalibrated without touching callers.
function bandScore(value: number, bands: [number, number][]): number {
  for (const [min, score] of bands) {
    if (value >= min) return score;
  }
  return bands[bands.length - 1][1];
}

const LIQUIDITY_BANDS: [number, number][] = [
  [50_000, 100],
  [10_000, 80],
  [1_000, 50],
  [100, 25],
  [0, 5],
];

export interface LiquidityHealthInput {
  liquidityUsd: number | null;
  liquidityChangePct24h: number | null;
  volume24hUsd: number | null;
}

export function buildLiquidityHealthTrace(input: LiquidityHealthInput): DimensionTrace {
  const levelAvailable = input.liquidityUsd !== null;
  const levelScore = levelAvailable ? bandScore(input.liquidityUsd!, LIQUIDITY_BANDS) : null;

  const changeAvailable = input.liquidityChangePct24h !== null;
  // Centred at 0% change = 50/100; +50% or more saturates to 100, -50% or
  // more saturates to 0 (handoff §4.3's own liquidity-collapse threshold).
  const changeScore = changeAvailable
    ? Math.max(0, Math.min(100, 50 + input.liquidityChangePct24h!))
    : null;

  const activityAvailable = input.volume24hUsd !== null;
  const activityScore = !activityAvailable
    ? null
    : input.volume24hUsd! === 0
      ? 20
      : input.volume24hUsd! >= 1_000
        ? 90
        : 50;

  const parameters: ParameterTrace[] = [
    {
      id: "liquidity_level",
      label: "Liquidity level",
      observedValue: levelAvailable ? `$${input.liquidityUsd!.toLocaleString(undefined, { maximumFractionDigits: 0 })}` : "unavailable",
      window: null,
      score: levelScore,
      weight: 0.4,
      contribution: levelScore != null ? levelScore * 0.4 : null,
      direction: "higher_better",
      available: levelAvailable,
      ruleId: "liq.level.banded.v1",
      explanation: levelAvailable
        ? `$${input.liquidityUsd!.toLocaleString(undefined, { maximumFractionDigits: 0 })} liquidity → parameter score ${levelScore}/100 → contributes ${(levelScore! * 0.4).toFixed(1)} points to Liquidity Health.`
        : "Liquidity level unavailable — excluded from this dimension's score.",
    },
    {
      id: "liquidity_change_24h",
      label: "Liquidity change (24h)",
      observedValue: changeAvailable ? `${input.liquidityChangePct24h! >= 0 ? "+" : ""}${input.liquidityChangePct24h!.toFixed(1)}%` : "tracking started",
      window: "24h",
      score: changeScore,
      weight: 0.3,
      contribution: changeScore != null ? changeScore * 0.3 : null,
      direction: "higher_better",
      available: changeAvailable,
      ruleId: "liq.change24h.centered.v1",
      explanation: changeAvailable
        ? `Liquidity change: ${input.liquidityChangePct24h! >= 0 ? "+" : ""}${input.liquidityChangePct24h!.toFixed(1)}% over 24h → parameter score ${changeScore!.toFixed(0)}/100 → contributes ${(changeScore! * 0.3).toFixed(1)} points to Liquidity Health.`
        : "Not enough history yet for a 24h liquidity baseline — excluded from this dimension's score.",
    },
    {
      id: "trading_activity_24h",
      label: "Trading activity (24h)",
      observedValue: activityAvailable ? `$${input.volume24hUsd!.toLocaleString(undefined, { maximumFractionDigits: 0 })} volume` : "unavailable",
      window: "24h",
      score: activityScore,
      weight: 0.3,
      contribution: activityScore != null ? activityScore * 0.3 : null,
      direction: "higher_better",
      available: activityAvailable,
      ruleId: "liq.activity24h.banded.v1",
      explanation: activityAvailable
        ? `24h volume: $${input.volume24hUsd!.toLocaleString(undefined, { maximumFractionDigits: 0 })} → parameter score ${activityScore}/100 → contributes ${(activityScore! * 0.3).toFixed(1)} points to Liquidity Health.`
        : "24h volume unavailable — excluded from this dimension's score.",
    },
  ];

  return aggregate("liquidity_health", "Liquidity Health", parameters);
}

export interface SecurityIntegrityInput {
  mintAuthorityEnabled: boolean | null;
  freezeAuthorityEnabled: boolean | null;
  concerningExtensions: string[] | null;
}

export function buildSecurityIntegrityTrace(input: SecurityIntegrityInput): DimensionTrace {
  const mintAvailable = input.mintAuthorityEnabled !== null;
  const mintScore = mintAvailable ? (input.mintAuthorityEnabled ? 0 : 100) : null;

  const freezeAvailable = input.freezeAuthorityEnabled !== null;
  const freezeScore = freezeAvailable ? (input.freezeAuthorityEnabled ? 0 : 100) : null;

  const extAvailable = input.concerningExtensions !== null;
  const extCount = input.concerningExtensions?.length ?? 0;
  const extScore = extAvailable ? (extCount > 0 ? 0 : 100) : null;

  const parameters: ParameterTrace[] = [
    {
      id: "mint_authority",
      label: "Mint authority",
      observedValue: mintAvailable ? (input.mintAuthorityEnabled ? "enabled" : "disabled") : "unavailable",
      window: null,
      score: mintScore,
      weight: 0.4,
      contribution: mintScore != null ? mintScore * 0.4 : null,
      direction: "higher_worse",
      available: mintAvailable,
      ruleId: "sec.mint_authority.binary.v1",
      explanation: mintAvailable
        ? `Mint authority is ${input.mintAuthorityEnabled ? "enabled" : "disabled"} on-chain → parameter score ${mintScore}/100 → contributes ${(mintScore! * 0.4).toFixed(1)} points to Security Integrity.`
        : "Mint authority state unavailable — excluded from this dimension's score.",
    },
    {
      id: "freeze_authority",
      label: "Freeze authority",
      observedValue: freezeAvailable ? (input.freezeAuthorityEnabled ? "enabled" : "disabled") : "unavailable",
      window: null,
      score: freezeScore,
      weight: 0.3,
      contribution: freezeScore != null ? freezeScore * 0.3 : null,
      direction: "higher_worse",
      available: freezeAvailable,
      ruleId: "sec.freeze_authority.binary.v1",
      explanation: freezeAvailable
        ? `Freeze authority is ${input.freezeAuthorityEnabled ? "enabled" : "disabled"} on-chain → parameter score ${freezeScore}/100 → contributes ${(freezeScore! * 0.3).toFixed(1)} points to Security Integrity.`
        : "Freeze authority state unavailable — excluded from this dimension's score.",
    },
    {
      id: "token2022_extensions",
      label: "Token-2022 extensions",
      observedValue: extAvailable ? (extCount > 0 ? input.concerningExtensions!.join(", ") : "none of concern") : "unavailable",
      window: null,
      score: extScore,
      weight: 0.3,
      contribution: extScore != null ? extScore * 0.3 : null,
      direction: "higher_worse",
      available: extAvailable,
      ruleId: "sec.token2022_ext.binary.v1",
      explanation: extAvailable
        ? extCount > 0
          ? `Extensions of concern: ${input.concerningExtensions!.join(", ")} → parameter score 0/100 → contributes 0.0 points to Security Integrity.`
          : `No Token-2022 extensions of concern → parameter score 100/100 → contributes ${(100 * 0.3).toFixed(1)} points to Security Integrity.`
        : "Token program/extension data unavailable — excluded from this dimension's score.",
    },
  ];

  return aggregate("security_integrity", "Security Integrity", parameters);
}

export interface ScoreTraces {
  liquidityHealth: DimensionTrace;
  securityIntegrity: DimensionTrace;
}

export function buildScoreTraces(
  input: LiquidityHealthInput & SecurityIntegrityInput,
): ScoreTraces {
  return {
    liquidityHealth: buildLiquidityHealthTrace(input),
    securityIntegrity: buildSecurityIntegrityTrace(input),
  };
}
