import { NextRequest, NextResponse } from "next/server";
import { isValidSolanaAddress } from "@/lib/address";
import { fetchMintMeta, HELIUS_RPC_URL } from "@/lib/helius";
import { getTokenMarketInfo, type TokenMarketResult } from "@/lib/coingecko";
import { getMintSecurityInfo } from "@/lib/solana";
import { resolveBadge, type TokenClass } from "@/lib/badge";
import { ESTABLISHED_MINTS } from "@/lib/established-mints";
import {
  recordAssessment,
  getLiquidityChangePct24h,
  getPriceChangePct24h,
  getLatestMarketSnapshot,
  getLatestBadge,
  getBadgeHistory,
  persistenceConfigured,
} from "@/lib/snapshots";
import { buildScoreTraces } from "@/lib/scoreTraces";
import { buildMarketHealth, buildDataConfidence } from "@/lib/headlineIndicators";

const STALE_THRESHOLD_MINUTES = 15; // 3x a ~5min target poll interval (§6.3)
const UNAVAILABLE_THRESHOLD_MINUTES = 60; // 12x

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ mint: string }> },
) {
  const { mint } = await params;

  if (!persistenceConfigured()) {
    return NextResponse.json({ history: [], historyAvailable: false });
  }

  const history = await getBadgeHistory(mint);
  return NextResponse.json({ history, historyAvailable: true });
}

// "Degen mode" (blueprint feature request): assess a single mint directly,
// independent of any wallet holding it. Reuses the exact same provider reads
// and badge logic as a wallet scan's per-token assessment — a token looked up
// this way and a token found in a scanned wallet must never disagree.
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ mint: string }> },
) {
  const heliusKey = process.env.HELIUS_API_KEY;
  const coingeckoKey = process.env.COINGECKO_API_KEY;
  if (!heliusKey) {
    return NextResponse.json({ error: "Server is missing HELIUS_API_KEY" }, { status: 500 });
  }
  if (!coingeckoKey) {
    return NextResponse.json({ error: "Server is missing COINGECKO_API_KEY" }, { status: 500 });
  }

  const { mint } = await params;
  if (!isValidSolanaAddress(mint)) {
    return NextResponse.json({ error: "Provide a valid token mint address" }, { status: 400 });
  }

  let market: TokenMarketResult;
  let security: Awaited<ReturnType<typeof getMintSecurityInfo>>;
  let meta: Awaited<ReturnType<typeof fetchMintMeta>>;
  try {
    [market, security, meta] = await Promise.all([
      getTokenMarketInfo(mint, coingeckoKey).catch(
        (e): TokenMarketResult => ({
          status: "error",
          message: e instanceof Error ? e.message : "unknown error",
        }),
      ),
      getMintSecurityInfo(mint, HELIUS_RPC_URL(heliusKey)).catch(() => null),
      fetchMintMeta(mint, heliusKey).catch(() => null),
    ]);
  } catch (error) {
    console.error("Token lookup failed", mint, error);
    return NextResponse.json(
      { error: "Token lookup failed. The provider may be unavailable — try again shortly." },
      { status: 502 },
    );
  }

  const fallbackSnapshot =
    market.status === "error" ? await getLatestMarketSnapshot(mint).catch(() => null) : null;

  let marketData = market.status === "found" ? market.data : null;
  let dataAgeMinutes: number | null = marketData ? 0 : null;
  let usingFallbackSnapshot = false;
  if (!marketData && fallbackSnapshot) {
    marketData = {
      mint,
      priceUsd: fallbackSnapshot.priceUsd,
      fdvUsd: null,
      marketCapUsd: null,
      totalLiquidityUsd: fallbackSnapshot.liquidityUsd,
      volume24hUsd: fallbackSnapshot.volume24hUsd,
      topPoolId: null,
      launchpadCompleted: null,
    };
    dataAgeMinutes = (Date.now() - new Date(fallbackSnapshot.observedAt).getTime()) / 60_000;
    usingFallbackSnapshot = true;
  }

  // Same provisional-then-confirmed classification as a wallet scan (blueprint
  // §5.1): a provider error must never read as spam evidence, only a
  // confirmed 404 (no pool anywhere we looked) can.
  let finalClass: TokenClass;
  if (ESTABLISHED_MINTS.has(mint)) {
    finalClass = "established";
  } else if (meta?.priceUsd != null || marketData) {
    finalClass = "assessable";
  } else if (market.status === "error") {
    finalClass = "unknown";
  } else {
    finalClass = "possible_spam";
  }

  const liquidityChangePct24h =
    finalClass === "assessable" ? await getLiquidityChangePct24h(mint) : null;
  const priceChangePct24h =
    finalClass === "assessable" ? await getPriceChangePct24h(mint) : null;

  const badgeResult = resolveBadge({
    tokenClass: finalClass,
    mintAuthorityEnabled: security?.mintAuthorityEnabled ?? null,
    freezeAuthorityEnabled: security?.freezeAuthorityEnabled ?? null,
    concerningExtensions: security?.concerningExtensions ?? null,
    liquidityUsd: marketData?.totalLiquidityUsd ?? null,
    liquidityChangePct24h,
    volume24hUsd: marketData?.volume24hUsd ?? null,
    dataAgeMinutes,
    staleThresholdMinutes: STALE_THRESHOLD_MINUTES,
    unavailableThresholdMinutes: UNAVAILABLE_THRESHOLD_MINUTES,
  });

  // Handoff v1.0 Phase 3 "alerts": read the prior badge before
  // recordAssessment() below overwrites it.
  const previousBadge = !usingFallbackSnapshot ? await getLatestBadge(mint) : null;
  const badgeAlert =
    previousBadge && previousBadge !== badgeResult.badge
      ? { fromBadge: previousBadge, toBadge: badgeResult.badge }
      : null;

  if (!usingFallbackSnapshot) {
    await recordAssessment({
      token: {
        mint,
        name: meta?.name ?? null,
        symbol: meta?.symbol ?? null,
        decimals: meta?.decimals ?? 0,
        tokenProgram: meta?.tokenProgram ?? "unknown",
      },
      tokenClass: finalClass,
      market: marketData,
      security,
      badge: badgeResult.badge,
      reasonCodes: badgeResult.reasonCodes,
      criticalFlags: badgeResult.criticalFlags,
      isStale: badgeResult.isStale,
    });
  }

  const scoreTraces = buildScoreTraces({
    liquidityUsd: marketData?.totalLiquidityUsd ?? null,
    liquidityChangePct24h,
    volume24hUsd: marketData?.volume24hUsd ?? null,
    mintAuthorityEnabled: security?.mintAuthorityEnabled ?? null,
    freezeAuthorityEnabled: security?.freezeAuthorityEnabled ?? null,
    concerningExtensions: security?.concerningExtensions ?? null,
  });

  const isUnavailable = dataAgeMinutes == null || dataAgeMinutes > UNAVAILABLE_THRESHOLD_MINUTES;
  const headline = {
    marketHealth: buildMarketHealth(scoreTraces.liquidityHealth, scoreTraces.securityIntegrity),
    dataConfidence: buildDataConfidence({
      liquidityHealth: scoreTraces.liquidityHealth,
      securityIntegrity: scoreTraces.securityIntegrity,
      isStale: badgeResult.isStale,
      isUnavailable,
      hasHistoryBaseline: liquidityChangePct24h !== null || priceChangePct24h !== null,
    }),
  };

  return NextResponse.json({
    mint,
    symbol: meta?.symbol ?? null,
    name: meta?.name ?? null,
    balance: 0,
    priceUsd: meta?.priceUsd ?? marketData?.priceUsd ?? null,
    valueUsd: null,
    tokenClass: finalClass,
    badge: badgeResult.badge,
    reasonCodes: badgeResult.reasonCodes,
    criticalFlags: badgeResult.criticalFlags,
    isStale: badgeResult.isStale,
    coverage: badgeResult.coverage,
    liquidityChangePct24h,
    priceChangePct24h,
    market: marketData,
    security,
    scoreTraces,
    headline,
    badgeAlert,
  });
}
