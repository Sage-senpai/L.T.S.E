// CoinGecko on-chain API client (Solana), Analyst-plan tier.
// Verified live against pro-api.coingecko.com with an Analyst key on 2026-12-08:
// token/pool responses do NOT include is_honeypot or mint/freeze authority —
// despite earlier docs/changelog references to "honeypot info", that field was
// not present in this plan's actual responses. Security Integrity must come from
// Solana RPC directly (see src/lib/solana.ts), matching the blueprint's original
// provider mapping (§7.1).

const BASE_URL = "https://pro-api.coingecko.com/api/v3/onchain";
const NETWORK = "solana";

function headers(apiKey: string): HeadersInit {
  return { "x-cg-pro-api-key": apiKey, accept: "application/json" };
}

export interface TokenMarketInfo {
  mint: string;
  priceUsd: number | null;
  fdvUsd: number | null;
  marketCapUsd: number | null;
  totalLiquidityUsd: number | null;
  volume24hUsd: number | null;
  topPoolId: string | null;
  launchpadCompleted: boolean | null;
}

interface CoinGeckoTokenResponse {
  data?: {
    attributes?: {
      price_usd?: string | null;
      fdv_usd?: string | null;
      market_cap_usd?: string | null;
      total_reserve_in_usd?: string | null;
      volume_usd?: { h24?: string | null };
      launchpad_details?: { completed?: boolean } | null;
    };
    relationships?: {
      top_pools?: { data?: { id?: string }[] };
    };
  };
}

// Distinguishes "no pool exists" (real evidence towards spam) from "we
// couldn't find out" (rate limit, outage — must never be treated as spam
// evidence, per blueprint §5.1: provider outages are never a negative signal).
export type TokenMarketResult =
  | { status: "found"; data: TokenMarketInfo }
  | { status: "not_found" } // confirmed 404 — no pool for this mint
  | { status: "error"; message: string }; // provider failure — unknown, not absent

/**
 * Per-token market data: price, liquidity proxy, volume, FDV, launchpad status.
 * Endpoint: /onchain/networks/{network}/tokens/{token_address}
 */
export async function getTokenMarketInfo(
  mintAddress: string,
  apiKey: string,
): Promise<TokenMarketResult> {
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}/networks/${NETWORK}/tokens/${mintAddress}`, {
      headers: headers(apiKey),
    });
  } catch (error) {
    return { status: "error", message: error instanceof Error ? error.message : "network error" };
  }

  if (res.status === 404) return { status: "not_found" };
  if (!res.ok) {
    return { status: "error", message: `CoinGecko token info request failed: ${res.status}` };
  }

  const json = (await res.json()) as CoinGeckoTokenResponse;
  const attrs = json.data?.attributes;
  if (!attrs) return { status: "not_found" };

  const toNum = (v: string | null | undefined) => (v != null ? Number(v) : null);

  return {
    status: "found",
    data: {
      mint: mintAddress,
      priceUsd: toNum(attrs.price_usd),
      fdvUsd: toNum(attrs.fdv_usd),
      marketCapUsd: toNum(attrs.market_cap_usd),
      totalLiquidityUsd: toNum(attrs.total_reserve_in_usd),
      volume24hUsd: toNum(attrs.volume_usd?.h24),
      topPoolId: json.data?.relationships?.top_pools?.data?.[0]?.id ?? null,
      launchpadCompleted: attrs.launchpad_details?.completed ?? null,
    },
  };
}
