import { NextRequest, NextResponse } from "next/server";
import { isValidSolanaAddress } from "@/lib/address";
import { fetchWalletFungibleTokens, HELIUS_RPC_URL } from "@/lib/helius";
import { getTokenMarketInfo, type TokenMarketResult } from "@/lib/coingecko";
import { getMintSecurityInfo, type MintSecurityInfo } from "@/lib/solana";
import { resolveBadge, type TokenClass } from "@/lib/badge";
import {
  recordAssessment,
  getLiquidityChangePct24h,
  getPriceChangePct24h,
  getLatestMarketSnapshot,
  getLatestBadge,
  type StoredMarketSnapshot,
} from "@/lib/snapshots";
import { ESTABLISHED_MINTS } from "@/lib/established-mints";
import { buildScoreTraces } from "@/lib/scoreTraces";
import { buildMarketHealth, buildDataConfidence, buildWalletSummary } from "@/lib/headlineIndicators";

// Quota guard (blueprint §8.3): cap live per-token provider joins per scan.
const MAX_ASSESSED_PER_SCAN = 15;
const STALE_THRESHOLD_MINUTES = 15; // 3x a ~5min target poll interval (§6.3)
const UNAVAILABLE_THRESHOLD_MINUTES = 60; // 12x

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

  if (!address || !isValidSolanaAddress(address)) {
    return NextResponse.json({ error: "Provide a valid public Solana address" }, { status: 400 });
  }

  let tokens: Awaited<ReturnType<typeof fetchWalletFungibleTokens>>["tokens"];
  let tokensTruncated = false;
  try {
    ({ tokens, truncated: tokensTruncated } = await fetchWalletFungibleTokens(address, heliusKey));
  } catch (error) {
    console.error("Wallet scan failed", error);
    return NextResponse.json(
      { error: "Wallet scan failed. The provider may be unavailable — try again shortly." },
      { status: 502 },
    );
  }

  // Classification is provisional until we've actually tried to find a pool for
  // the token: "no price from Helius" alone is not evidence of spam (blueprint
  // §4.4 — spam is "no pool, no liquidity, or unsolicited-transfer patterns").
  const provisional = tokens.map((t) => ({
    ...t,
    tokenClass: (ESTABLISHED_MINTS.has(t.mint) ? "established" : "unknown") as TokenClass,
  }));

  const toAssess = provisional
    .filter((t) => t.tokenClass === "unknown")
    .sort((a, b) => (b.valueUsd ?? 0) - (a.valueUsd ?? 0))
    .slice(0, MAX_ASSESSED_PER_SCAN);

  const assessments = new Map<
    string,
    { market: TokenMarketResult; security: MintSecurityInfo | null; fallbackSnapshot: StoredMarketSnapshot | null }
  >();
  await Promise.all(
    toAssess.map(async (t) => {
      const [market, security] = await Promise.all([
        getTokenMarketInfo(t.mint, coingeckoKey).catch(
          (e): TokenMarketResult => ({
            status: "error",
            message: e instanceof Error ? e.message : "unknown error",
          }),
        ),
        getMintSecurityInfo(t.mint, HELIUS_RPC_URL(heliusKey)).catch(() => null),
      ]);
      // Stale-provider resilience (blueprint §16 fixture): a live CoinGecko
      // failure shouldn't instantly drop the token to "unavailable" if we
      // have a recent-enough cached reading — fall back to it and let the
      // badge resolver grade its real age instead.
      const fallbackSnapshot =
        market.status === "error" ? await getLatestMarketSnapshot(t.mint).catch(() => null) : null;
      assessments.set(t.mint, { market, security, fallbackSnapshot });
    }),
  );
  const holdings = await Promise.all(
    provisional.map(async (t) => {
      const assessment = assessments.get(t.mint);
      let marketData = assessment?.market.status === "found" ? assessment.market.data : null;

      // When the live call failed but we have a cached snapshot, use it —
      // graded on its real age — instead of treating the token as unassessed.
      let dataAgeMinutes: number | null = marketData ? 0 : null;
      let usingFallbackSnapshot = false;
      if (!marketData && assessment?.fallbackSnapshot) {
        const snap = assessment.fallbackSnapshot;
        marketData = {
          mint: t.mint,
          priceUsd: snap.priceUsd,
          fdvUsd: null,
          marketCapUsd: null,
          totalLiquidityUsd: snap.liquidityUsd,
          volume24hUsd: snap.volume24hUsd,
          topPoolId: null,
          launchpadCompleted: null,
        };
        dataAgeMinutes = (Date.now() - new Date(snap.observedAt).getTime()) / 60_000;
        usingFallbackSnapshot = true;
      }

      // Provider errors must never read as spam evidence (blueprint §5.1): only a
      // confirmed 404 ("not_found") or a genuinely unassessed token can lead there,
      // and only the former is real evidence of "no pool anywhere we looked".
      let finalClass: TokenClass;
      if (t.tokenClass === "established") {
        finalClass = "established";
      } else if (t.priceUsd !== null || marketData) {
        finalClass = "assessable";
      } else if (!assessment || assessment.market.status === "error") {
        finalClass = "unknown"; // not assessed, or provider failed — never spam
      } else {
        finalClass = "possible_spam"; // confirmed: no Helius price, no CoinGecko pool
      }

      // Real trend, not a guess: compares our own stored snapshots, so it's
      // null until two observations ~24h apart actually exist for this mint.
      const liquidityChangePct24h =
        finalClass === "assessable" ? await getLiquidityChangePct24h(t.mint) : null;
      const priceChangePct24h =
        finalClass === "assessable" ? await getPriceChangePct24h(t.mint) : null;

      const badgeResult = resolveBadge({
        tokenClass: finalClass,
        mintAuthorityEnabled: assessment?.security?.mintAuthorityEnabled ?? null,
        freezeAuthorityEnabled: assessment?.security?.freezeAuthorityEnabled ?? null,
        concerningExtensions: assessment?.security?.concerningExtensions ?? null,
        liquidityUsd: marketData?.totalLiquidityUsd ?? null,
        liquidityChangePct24h,
        volume24hUsd: marketData?.volume24hUsd ?? null,
        dataAgeMinutes,
        staleThresholdMinutes: STALE_THRESHOLD_MINUTES,
        unavailableThresholdMinutes: UNAVAILABLE_THRESHOLD_MINUTES,
      });

      // Handoff v1.0 Phase 3 "alerts": a badge-change alert compares only
      // against what was actually observed last scan — read it before
      // recordAssessment() below overwrites it. Skipped for fallback-snapshot
      // reads, same reasoning as the persistence skip just below: no new
      // observation actually happened.
      const previousBadge =
        assessment && !usingFallbackSnapshot ? await getLatestBadge(t.mint) : null;
      const badgeAlert =
        previousBadge && previousBadge !== badgeResult.badge
          ? { fromBadge: previousBadge, toBadge: badgeResult.badge }
          : null;

      // Only persist when we actually performed a live lookup this scan — a
      // quota-skipped token (no `assessment`) has nothing new to record, and
      // writing an empty snapshot for it every scan would grow the table
      // without adding information. A fallback-snapshot read is also not a
      // new observation: re-inserting the same old numbers under today's
      // timestamp would corrupt the real observed_at history that
      // getLiquidityChangePct24h relies on to measure elapsed time.
      if (assessment && !usingFallbackSnapshot) {
        await recordAssessment({
          token: {
            mint: t.mint,
            name: t.name,
            symbol: t.symbol,
            decimals: t.decimals,
            tokenProgram: t.tokenProgram,
          },
          tokenClass: finalClass,
          market: marketData,
          security: assessment.security,
          badge: badgeResult.badge,
          reasonCodes: badgeResult.reasonCodes,
          criticalFlags: badgeResult.criticalFlags,
          isStale: badgeResult.isStale,
        });
      }

      // Handoff v1.0 §4/6/9: every displayed score must carry its own
      // calculation trace, not just the badge's reason codes.
      const scoreTraces = buildScoreTraces({
        liquidityUsd: marketData?.totalLiquidityUsd ?? null,
        liquidityChangePct24h,
        volume24hUsd: marketData?.volume24hUsd ?? null,
        mintAuthorityEnabled: assessment?.security?.mintAuthorityEnabled ?? null,
        freezeAuthorityEnabled: assessment?.security?.freezeAuthorityEnabled ?? null,
        concerningExtensions: assessment?.security?.concerningExtensions ?? null,
      });

      // Handoff v1.0 §8: deterministic headline indicators derived from the
      // same traces — Market Health re-normalises across whichever of the
      // two implemented dimensions are eligible, Data Confidence factors in
      // staleness and the ~24h history-depth cap.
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

      return {
        ...t,
        tokenClass: finalClass,
        ...badgeResult,
        liquidityChangePct24h,
        priceChangePct24h,
        market: marketData,
        security: assessment?.security ?? null,
        usingFallbackSnapshot,
        scoreTraces,
        headline,
        badgeAlert,
      };
    }),
  );

  // A handful of known spam-magnet addresses accumulate thousands of tiny
  // dust tokens (confirmed live during QA: the public burn/incinerator
  // address alone had 3000+). Sending every one of those to the browser as
  // full JSON risks hanging the UI on render for no benefit — cap what's
  // returned, same exposure-weighted ranking as the UI uses, and say so.
  const MAX_HOLDINGS_RETURNED = 500;
  const EXPOSURE_WEIGHT = { red: 1, grey: 0.6, yellow: 0.4, green: 0.1 } as const;
  const returnedHoldings =
    holdings.length <= MAX_HOLDINGS_RETURNED
      ? holdings
      : [...holdings]
          .sort(
            (a, b) =>
              (b.valueUsd ?? 0) * EXPOSURE_WEIGHT[b.badge] -
              (a.valueUsd ?? 0) * EXPOSURE_WEIGHT[a.badge],
          )
          .slice(0, MAX_HOLDINGS_RETURNED);

  // Wallet-level rollup — computed over every holding (not just what's
  // returned after the dust-cap above), so the summary reflects the whole
  // wallet even when the detailed list is truncated.
  const walletSummary = buildWalletSummary(holdings);

  return NextResponse.json({
    address,
    asOf: new Date().toISOString(),
    tokenCount: holdings.length,
    assessedCount: toAssess.length,
    truncated: tokensTruncated,
    holdingsOmitted: holdings.length - returnedHoldings.length,
    walletSummary,
    holdings: returnedHoldings,
  });
}
