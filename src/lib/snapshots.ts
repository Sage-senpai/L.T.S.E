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
  isStale: boolean;
}): Promise<void> {
  if (!persistenceConfigured()) return;

  const { token, tokenClass, market, security, badge, reasonCodes, criticalFlags, isStale } = params;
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

    const quality = isStale ? "stale" : market ? "provider_reported" : "unavailable";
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
      is_stale: isStale,
      badge_rules_version: "v0.1",
      score_history_id: scoreRow?.id ?? null,
    });

    // Every assessable-class assessment gets a ledger entry, including grey
    // ones — a grey badge caused by a transient outage still needs to be
    // checked against its outcome later (blueprint §13.4: preserve the
    // evaluation universe, don't selectively exclude).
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

    void snapshot; // kept for clarity/future use; id not currently needed downstream
  } catch (error) {
    // Persistence is best-effort for the live badge path — never fail the scan over it.
    console.error("Failed to record assessment", token.mint, error);
  }
}

const HOUR_MS = 3_600_000;
const TARGET_WINDOW_HOURS = 24;
const WINDOW_TOLERANCE_HOURS = 4; // accept a baseline snapshot 20-28h old as "~24h ago"

/**
 * Shared ~24h percent-change calculation over a single numeric
 * metric_snapshots column, computed from our own stored snapshot history.
 * Returns null unless we have both a recent snapshot and a baseline snapshot
 * genuinely close to 24h old — two snapshots a few minutes apart (normal
 * under frequent re-scanning) must NOT be read as a 24h trend, or an
 * illiquid pump.fun pool's normal wobble would falsely trigger the
 * liquidity-collapse critical flag (or a false price-momentum read).
 */
async function get24hPctChange(
  mintAddress: string,
  column: "liquidity_usd" | "price_usd",
): Promise<number | null> {
  if (!persistenceConfigured()) return null;

  const supabase = supabaseServiceClient();
  const since = new Date(Date.now() - (TARGET_WINDOW_HOURS + WINDOW_TOLERANCE_HOURS + 1) * HOUR_MS).toISOString();
  const { data, error } = await supabase
    .from("metric_snapshots")
    .select(`observed_at, ${column}`)
    .eq("chain", CHAIN)
    .eq("mint_address", mintAddress)
    .gte("observed_at", since)
    .not(column, "is", null)
    .order("observed_at", { ascending: true })
    .limit(500);

  if (error || !data || data.length < 2) return null;
  const rows = data as unknown as Array<{ observed_at: string } & Record<typeof column, number | null>>;

  const latest = rows[rows.length - 1];
  const latestMs = new Date(latest.observed_at).getTime();
  const latestValue = latest[column];

  // Find the snapshot whose age is closest to 24h, but only accept it if
  // it's genuinely within the tolerance band — otherwise we don't have a
  // real 24h baseline yet.
  let best: { value: number; ageHours: number } | null = null;
  for (const row of rows) {
    if (row === latest || row[column] == null) continue;
    const ageHours = (latestMs - new Date(row.observed_at).getTime()) / HOUR_MS;
    const distanceFromTarget = Math.abs(ageHours - TARGET_WINDOW_HOURS);
    if (distanceFromTarget <= WINDOW_TOLERANCE_HOURS) {
      if (!best || distanceFromTarget < Math.abs(best.ageHours - TARGET_WINDOW_HOURS)) {
        best = { value: row[column]!, ageHours };
      }
    }
  }

  if (!best || !latestValue || best.value === 0) return null;

  return ((latestValue - best.value) / best.value) * 100;
}

export async function getLiquidityChangePct24h(mintAddress: string): Promise<number | null> {
  return get24hPctChange(mintAddress, "liquidity_usd");
}

/**
 * Price % change over ~24h — the handoff v1.0 §10 "Performance marker": a
 * separate trend arrow/return metric that must never be merged into the
 * health ring's dimension scoring. Reuses the exact same stored-snapshot
 * infra as the liquidity trend, just against the price_usd column.
 */
export async function getPriceChangePct24h(mintAddress: string): Promise<number | null> {
  return get24hPctChange(mintAddress, "price_usd");
}

export interface StoredMarketSnapshot {
  observedAt: string;
  priceUsd: number | null;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
}

/**
 * Most recent stored market snapshot for a mint, regardless of age. Used only
 * as a fallback when a live provider call fails this scan (blueprint §5.1 /
 * §16 stale-provider fixture): rather than dropping the token to "unavailable"
 * every time CoinGecko has a blip, the badge resolver can grade this cached
 * reading on its real age — fresh, stale, or too old to use — instead of
 * losing the assessment outright.
 */
export async function getLatestMarketSnapshot(mintAddress: string): Promise<StoredMarketSnapshot | null> {
  if (!persistenceConfigured()) return null;

  const supabase = supabaseServiceClient();
  const { data, error } = await supabase
    .from("metric_snapshots")
    .select("observed_at, price_usd, liquidity_usd, volume_24h_usd")
    .eq("chain", CHAIN)
    .eq("mint_address", mintAddress)
    .order("observed_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !data) return null;

  return {
    observedAt: data.observed_at,
    priceUsd: data.price_usd,
    liquidityUsd: data.liquidity_usd,
    volume24hUsd: data.volume_24h_usd,
  };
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

/**
 * The single most recent stored badge for a token, read BEFORE this scan's
 * recordAssessment() writes a new one — handoff v1.0 Phase 3 "alerts": a
 * badge-change alert only ever compares against what was actually observed
 * last time, never a guess at what might have changed.
 */
export async function getLatestBadge(mintAddress: string): Promise<string | null> {
  if (!persistenceConfigured()) return null;

  const supabase = supabaseServiceClient();
  const { data, error } = await supabase
    .from("badge_states")
    .select("badge")
    .eq("chain", CHAIN)
    .eq("mint_address", mintAddress)
    .order("assessed_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !data) return null;
  return data.badge;
}
