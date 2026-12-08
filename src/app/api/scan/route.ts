import { NextRequest, NextResponse } from "next/server";
import { fetchWalletFungibleTokens, HELIUS_RPC_URL } from "@/lib/helius";
import { getTokenMarketInfo, type TokenMarketInfo } from "@/lib/coingecko";
import { getMintSecurityInfo, type MintSecurityInfo } from "@/lib/solana";
import { resolveBadge, type TokenClass } from "@/lib/badge";
import { recordAssessment, getLiquidityChangePct24h } from "@/lib/snapshots";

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

  const assessments = new Map<string, { market: TokenMarketInfo | null; security: MintSecurityInfo | null }>();
  await Promise.all(
    toAssess.map(async (t) => {
      const [market, security] = await Promise.all([
        getTokenMarketInfo(t.mint, coingeckoKey).catch(() => null),
        getMintSecurityInfo(t.mint, HELIUS_RPC_URL(heliusKey)).catch(() => null),
      ]);
      assessments.set(t.mint, { market, security });
    }),
  );

  const holdings = await Promise.all(
    provisional.map(async (t) => {
      const assessment = assessments.get(t.mint);
      const hasMarketEvidence = t.priceUsd !== null || assessment?.market != null;

      const finalClass: TokenClass =
        t.tokenClass === "established"
          ? "established"
          : hasMarketEvidence
            ? "assessable"
            : "possible_spam"; // inferred only — no pool/price found anywhere we looked

      // Real trend, not a guess: compares our own stored snapshots, so it's
      // null until two observations ~24h apart actually exist for this mint.
      const liquidityChangePct24h =
        finalClass === "assessable" ? await getLiquidityChangePct24h(t.mint) : null;

      const badgeResult = resolveBadge({
        tokenClass: finalClass,
        mintAuthorityEnabled: assessment?.security?.mintAuthorityEnabled ?? null,
        freezeAuthorityEnabled: assessment?.security?.freezeAuthorityEnabled ?? null,
        concerningExtensions: assessment?.security?.concerningExtensions ?? null,
        liquidityUsd: assessment?.market?.totalLiquidityUsd ?? null,
        liquidityChangePct24h,
        dataAgeMinutes: assessment?.market ? 0 : null, // live call just made; stored snapshots carry real age
        staleThresholdMinutes: STALE_THRESHOLD_MINUTES,
        unavailableThresholdMinutes: UNAVAILABLE_THRESHOLD_MINUTES,
      });

      if (finalClass === "assessable") {
        await recordAssessment({
          token: {
            mint: t.mint,
            name: t.name,
            symbol: t.symbol,
            decimals: t.decimals,
            tokenProgram: t.tokenProgram,
          },
          tokenClass: finalClass,
          market: assessment?.market ?? null,
          security: assessment?.security ?? null,
          badge: badgeResult.badge,
          reasonCodes: badgeResult.reasonCodes,
          criticalFlags: badgeResult.criticalFlags,
        });
      }

      return {
        ...t,
        tokenClass: finalClass,
        ...badgeResult,
        liquidityChangePct24h,
        market: assessment?.market ?? null,
        security: assessment?.security ?? null,
      };
    }),
  );

  return NextResponse.json({
    address,
    asOf: new Date().toISOString(),
    tokenCount: holdings.length,
    assessedCount: toAssess.length,
    holdings,
  });
}
