// Badge resolver — blueprint §4. Thresholds are the document's initial
// hypotheses, versioned so they can be recalibrated without losing history.

export const BADGE_RULES_VERSION = "v0.1";

export type Badge = "green" | "yellow" | "red" | "grey";
export type TokenClass = "established" | "possible_spam" | "unknown" | "assessable";

export interface BadgeInput {
  tokenClass: TokenClass;
  // Security Integrity (Solana RPC)
  mintAuthorityEnabled: boolean | null; // null = unavailable
  freezeAuthorityEnabled: boolean | null;
  concerningExtensions: string[] | null;
  // Liquidity Health (CoinGecko)
  liquidityUsd: number | null; // null = unavailable
  liquidityChangePct24h: number | null; // negative = declined
  // Market Activity (CoinGecko) — minimal slice: distinguishes genuinely zero
  // trading from "we don't have this number" (null stays neutral; 0 does not).
  volume24hUsd: number | null;
  // Freshness
  dataAgeMinutes: number | null;
  staleThresholdMinutes: number;
  unavailableThresholdMinutes: number;
}

export interface BadgeResult {
  badge: Badge;
  reasonCodes: string[];
  criticalFlags: string[];
  isStale: boolean;
  coverage: number; // 0-1, share of required dimensions with sufficient inputs
}

const LIQUIDITY_COLLAPSE_PCT = -50; // blueprint §4.3 initial hypothesis

export function resolveBadge(input: BadgeInput): BadgeResult {
  const criticalFlags: string[] = [];
  const reasonCodes: string[] = [];

  // 1. Class rule
  if (input.tokenClass === "established") {
    return {
      badge: "grey",
      reasonCodes: ["not assessed: established asset"],
      criticalFlags: [],
      isStale: false,
      coverage: 0,
    };
  }
  if (input.tokenClass === "possible_spam") {
    return {
      badge: "grey",
      reasonCodes: ["possible spam (inferred)"],
      criticalFlags: [],
      isStale: false,
      coverage: 0,
    };
  }

  // Freshness
  const isUnavailable =
    input.dataAgeMinutes == null || input.dataAgeMinutes > input.unavailableThresholdMinutes;
  const isStale =
    !isUnavailable && input.dataAgeMinutes! > input.staleThresholdMinutes;

  // Required-dimension coverage: Liquidity Health + Security Integrity (§6.2)
  const securityAvailable = input.mintAuthorityEnabled !== null && input.freezeAuthorityEnabled !== null;
  const liquidityAvailable = input.liquidityUsd !== null;
  const requiredAvailable = [securityAvailable, liquidityAvailable];
  const coverage = requiredAvailable.filter(Boolean).length / requiredAvailable.length;

  // 2. Critical flags (evaluated even if other coverage is thin — §4.2 step 2)
  if (input.freezeAuthorityEnabled === true) {
    criticalFlags.push("freeze_authority_enabled");
    reasonCodes.push("Freeze authority enabled");
  }
  if (input.mintAuthorityEnabled === true) {
    criticalFlags.push("mint_authority_enabled");
    reasonCodes.push("Mint authority enabled");
  }
  if ((input.concerningExtensions?.length ?? 0) > 0) {
    criticalFlags.push("token2022_extension_of_concern");
    reasonCodes.push(`Token-2022 extensions of concern: ${input.concerningExtensions!.join(", ")}`);
  }
  if (input.liquidityChangePct24h != null && input.liquidityChangePct24h <= LIQUIDITY_COLLAPSE_PCT) {
    criticalFlags.push("liquidity_collapse");
    reasonCodes.push(`Liquidity fell ${Math.abs(input.liquidityChangePct24h).toFixed(0)}% in 24h`);
  }

  if (criticalFlags.length > 0) {
    if (isStale) reasonCodes.push("Flag based on stale data");
    return { badge: "red", reasonCodes, criticalFlags, isStale, coverage };
  }

  // 3. Unavailable required dimensions -> grey
  if (!securityAvailable || !liquidityAvailable) {
    reasonCodes.push(
      !securityAvailable && !liquidityAvailable
        ? "Security and liquidity data unavailable"
        : !securityAvailable
          ? "Security data unavailable"
          : "Liquidity data unavailable",
    );
    return { badge: "grey", reasonCodes, criticalFlags, isStale, coverage };
  }

  // 4. Stale/unavailable data forces grey (unless a critical flag already fired above)
  if (isUnavailable) {
    reasonCodes.push("Data unavailable");
    return { badge: "grey", reasonCodes, criticalFlags, isStale: true, coverage };
  }

  // 5/6/7: with only two required dimensions in this slice, treat low
  // liquidity or confirmed-zero activity as the yellow/green split; a fuller
  // Market Health composite lands once Market Activity + Growth Momentum are
  // fully wired in. volume24hUsd === 0 is a real, confirmed reading (not
  // "unavailable") — found live during QA: a token with leftover liquidity
  // but zero trades for 24h was badging green with no activity check at all.
  if (input.liquidityUsd !== null && input.liquidityUsd < 1000) {
    reasonCodes.push("Liquidity very low for this cohort");
    return { badge: "yellow", reasonCodes, criticalFlags, isStale, coverage };
  }
  if (input.volume24hUsd === 0) {
    reasonCodes.push("No trading activity in the last 24h");
    return { badge: "yellow", reasonCodes, criticalFlags, isStale, coverage };
  }

  reasonCodes.push("No critical flags; liquidity and security checks passed");
  return {
    badge: isStale ? "yellow" : "green",
    reasonCodes: isStale ? [...reasonCodes, "Data is stale"] : reasonCodes,
    criticalFlags,
    isStale,
    coverage,
  };
}
