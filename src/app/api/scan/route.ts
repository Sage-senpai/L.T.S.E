import { NextRequest, NextResponse } from "next/server";
import { fetchWalletFungibleTokens, HELIUS_RPC_URL } from "@/lib/helius";
import { getTokenMarketInfo } from "@/lib/coingecko";
import { getMintSecurityInfo } from "@/lib/solana";
import { resolveBadge, type TokenClass } from "@/lib/badge";

// Native SOL + major stablecoins/LSTs: not scored by the long-tail model (blueprint §4.4).
const ESTABLISHED_MINTS = new Set([
  "So11111111111111111111111111111111111111112", // wrapped SOL
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // USDC
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", // USDT
]);

const SOLANA_ADDRESS_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

// Quota guard (blueprint §8.3): cap live per-token provider joins per scan.
const MAX_ASSESSED_PER_SCAN = 15;
const STALE_THRESHOLD_MINUTES = 15; // 3x a ~5min target poll interval (§6.3)
const UNAVAILABLE_THRESHOLD_MINUTES = 60; // 12x

function classify(hasPrice: boolean, mint: string): TokenClass {
  if (ESTABLISHED_MINTS.has(mint)) return "established";
  if (!hasPrice) return "possible_spam"; // heuristic only, worded as "possible" (§4.4)
  return "assessable";
}

export async function POST(request: NextRequest) {
  const heliusKey = process.env.HELIUS_API_KEY;
  const coingeckoKey = process.env.COINGECKO_API_KEY;
  if (!heliusKey) {
    return NextResponse.json({ error: "Server is missing HELIUS_API_KEY" }, { status: 500 });
  }
  if (!coingeckoKey) {
    return NextResponse.json({ error: "Server is missing COINGECKO_API_KEY" }, { status: 500 });
  }

  let address: string | undefined;
  try {
    const body = (await request.json()) as { address?: string };
    address = body.address?.trim();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!address || !SOLANA_ADDRESS_RE.test(address)) {
    return NextResponse.json({ error: "Provide a valid public Solana address" }, { status: 400 });
  }

  let tokens;
  try {
    tokens = await fetchWalletFungibleTokens(address, heliusKey);
  } catch (error) {
    console.error("Wallet scan failed", error);
    return NextResponse.json(
      { error: "Wallet scan failed. The provider may be unavailable — try again shortly." },
      { status: 502 },
    );
  }

  const classified = tokens.map((t) => ({
    ...t,
    tokenClass: classify(t.priceUsd !== null, t.mint),
  }));

  // Rank by position value so the quota guard spends its budget on what matters most.
  const toAssess = classified
    .filter((t) => t.tokenClass === "assessable")
    .sort((a, b) => (b.valueUsd ?? 0) - (a.valueUsd ?? 0))
    .slice(0, MAX_ASSESSED_PER_SCAN);

  const assessedByMint = new Map<string, Awaited<ReturnType<typeof assessOne>>>();
  await Promise.all(
    toAssess.map(async (t) => {
      assessedByMint.set(t.mint, await assessOne(t.mint, coingeckoKey, heliusKey));
    }),
  );

  const holdings = classified.map((t) => {
    const assessment = assessedByMint.get(t.mint);
    if (t.tokenClass !== "assessable" || !assessment) {
      const badgeResult = resolveBadge({
        tokenClass: t.tokenClass,
        mintAuthorityEnabled: null,
        freezeAuthorityEnabled: null,
        concerningExtensions: null,
        liquidityUsd: null,
        liquidityChangePct24h: null,
        dataAgeMinutes: null,
        staleThresholdMinutes: STALE_THRESHOLD_MINUTES,
        unavailableThresholdMinutes: UNAVAILABLE_THRESHOLD_MINUTES,
      });
      return { ...t, ...badgeResult, market: null, security: null };
    }
    return {
      ...t,
      ...assessment.badgeResult,
      market: assessment.market,
      security: assessment.security,
    };
  });

  return NextResponse.json({
    address,
    asOf: new Date().toISOString(),
    tokenCount: holdings.length,
    assessedCount: toAssess.length,
    holdings,
  });
}

async function assessOne(mint: string, coingeckoKey: string, heliusKey: string) {
  const [market, security] = await Promise.all([
    getTokenMarketInfo(mint, coingeckoKey).catch(() => null),
    getMintSecurityInfo(mint, HELIUS_RPC_URL(heliusKey)).catch(() => null),
  ]);

  const badgeResult = resolveBadge({
    tokenClass: "assessable",
    mintAuthorityEnabled: security?.mintAuthorityEnabled ?? null,
    freezeAuthorityEnabled: security?.freezeAuthorityEnabled ?? null,
    concerningExtensions: security?.concerningExtensions ?? null,
    liquidityUsd: market?.totalLiquidityUsd ?? null,
    liquidityChangePct24h: null, // needs our own snapshot history (day 3+), not a single read
    dataAgeMinutes: market ? 0 : null, // live call just made; stored snapshots will carry real age
    staleThresholdMinutes: STALE_THRESHOLD_MINUTES,
    unavailableThresholdMinutes: UNAVAILABLE_THRESHOLD_MINUTES,
  });

  return { market, security, badgeResult };
}
