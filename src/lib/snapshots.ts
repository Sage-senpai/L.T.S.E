import { supabaseServiceClient } from "@/lib/supabase";
import type { TokenMarketInfo } from "@/lib/coingecko";
import type { MintSecurityInfo } from "@/lib/solana";
import type { Badge } from "@/lib/badge";

const CHAIN = "solana";

/** True only when Supabase env vars are actually present — lets routes degrade gracefully. */
export function persistenceConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY,
  );
}

interface TokenMeta {
  mint: string;
  name: string | null;
  symbol: string | null;
  decimals: number;
  tokenProgram: string;
}

/**
 * Writes the token record, its classification, a metric snapshot, score
 * history, badge state, and a pending assessment-ledger entry for one token.
 * No-ops quietly if persistence isn't configured — callers should still
 * compute badges from live data either way.
 */
export async function recordAssessment(params: {
  token: TokenMeta;
  tokenClass: string;
  market: TokenMarketInfo | null;
  security: MintSecurityInfo | null;
  badge: Badge;
  reasonCodes: string[];
  criticalFlags: string[];
}): Promise<void> {
  if (!persistenceConfigured()) return;

  const { token, tokenClass, market, security, badge, reasonCodes, criticalFlags } = params;
  const supabase = supabaseServiceClient();
  const now = new Date().toISOString();

  try {
    await supabase.from("tokens").upsert(
      {
        chain: CHAIN,
        mint_address: token.mint,
        name: token.name,
        symbol: token.symbol,
        decimals: token.decimals,
        token_program: token.tokenProgram,
      },
      { onConflict: "chain,mint_address", ignoreDuplicates: false },
    );

    await supabase.from("token_classes").upsert(
      {
        chain: CHAIN,
        mint_address: token.mint,
        class: tokenClass,
        classified_at: now,
      },
      { onConflict: "chain,mint_address" },
    );

    const quality = market ? "provider_reported" : "unavailable";
    const { data: snapshot } = await supabase
      .from("metric_snapshots")
      .insert({
        chain: CHAIN,
        mint_address: token.mint,
        observed_at: now,
        collected_at: now,
        price_usd: market?.priceUsd ?? null,
        liquidity_usd: market?.totalLiquidityUsd ?? null,
        volume_24h_usd: market?.volume24hUsd ?? null,
        is_honeypot: null, // not available at this plan tier — see src/lib/coingecko.ts
        mint_authority_enabled: security?.mintAuthorityEnabled ?? null,
        freeze_authority_enabled: security?.freezeAuthorityEnabled ?? null,
        source: "coingecko+solana-rpc",
        quality_status: quality,
      })
      .select("id")
      .single();

    const { data: scoreRow } = await supabase
      .from("score_history")
      .insert({
        chain: CHAIN,
        mint_address: token.mint,
        assessed_at: now,
        scoring_version: "v0.1",
      })
      .select("id")
      .single();

    await supabase.from("badge_states").insert({
      chain: CHAIN,
      mint_address: token.mint,
      assessed_at: now,
      badge,
      reason_codes: reasonCodes,
      critical_flags: criticalFlags,
      badge_rules_version: "v0.1",
      score_history_id: scoreRow?.id ?? null,
    });

    if (badge !== "grey") {
      const horizons = [1, 7, 14, 30];
      await supabase.from("assessment_ledger").insert(
        horizons.map((days) => ({
          chain: CHAIN,
          mint_address: token.mint,
          assessed_at: now,
          badge,
          scoring_version: "v0.1",
          horizon_days: days,
          maturity_at: new Date(Date.now() + days * 86_400_000).toISOString(),
        })),
      );
    }

    void snapshot; // kept for clarity/future use; id not currently needed downstream
  } catch (error) {
    // Persistence is best-effort for the live badge path — never fail the scan over it.
    console.error("Failed to record assessment", token.mint, error);
  }
}

/**
 * Liquidity % change over ~24h, computed from our own stored snapshot
 * history. Returns null until we have at least two snapshots spanning that
 * window — a single live read can never show a trend.
 */
export async function getLiquidityChangePct24h(mintAddress: string): Promise<number | null> {
  if (!persistenceConfigured()) return null;

  const supabase = supabaseServiceClient();
  const since = new Date(Date.now() - 26 * 3_600_000).toISOString(); // small buffer past 24h
  const { data, error } = await supabase
    .from("metric_snapshots")
    .select("observed_at, liquidity_usd")
    .eq("chain", CHAIN)
    .eq("mint_address", mintAddress)
    .gte("observed_at", since)
    .not("liquidity_usd", "is", null)
    .order("observed_at", { ascending: true })
    .limit(200);

  if (error || !data || data.length < 2) return null;

  const oldest = data[0];
  const latest = data[data.length - 1];
  if (!oldest.liquidity_usd || oldest.liquidity_usd === 0) return null;

  return ((latest.liquidity_usd - oldest.liquidity_usd) / oldest.liquidity_usd) * 100;
}

export interface StoredBadgeEvent {
  assessedAt: string;
  badge: string;
  reasonCodes: string[];
}

/** Recent badge history for one token, for the drawer's "changed since" view. */
export async function getBadgeHistory(mintAddress: string, limit = 10): Promise<StoredBadgeEvent[]> {
  if (!persistenceConfigured()) return [];

  const supabase = supabaseServiceClient();
  const { data, error } = await supabase
    .from("badge_states")
    .select("assessed_at, badge, reason_codes")
    .eq("chain", CHAIN)
    .eq("mint_address", mintAddress)
    .order("assessed_at", { ascending: false })
    .limit(limit);

  if (error || !data) return [];

  return data.map((row) => ({
    assessedAt: row.assessed_at,
    badge: row.badge,
    reasonCodes: row.reason_codes ?? [],
  }));
}
