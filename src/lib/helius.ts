export const HELIUS_RPC_URL = (apiKey: string) =>
  `https://mainnet.helius-rpc.com/?api-key=${apiKey}`;

export interface WalletToken {
  mint: string;
  tokenProgram: string;
  balance: number;
  decimals: number;
  symbol: string | null;
  name: string | null;
  logoUri: string | null;
  priceUsd: number | null;
  valueUsd: number | null;
  mintExtensions: unknown | null;
}

interface HeliusAsset {
  id: string;
  interface: string;
  token_info?: {
    balance?: number;
    decimals?: number;
    symbol?: string;
    token_program?: string;
    price_info?: { price_per_token?: number; total_price?: number };
  };
  content?: {
    metadata?: { name?: string; symbol?: string };
    links?: { image?: string };
  };
  mint_extensions?: unknown;
}

interface HeliusGetAssetsByOwnerResponse {
  result?: { items?: HeliusAsset[] };
  error?: { message?: string };
}

const PAGE_LIMIT = 1000; // Helius DAS max page size

// Safety cap on total pages fetched for one scan. getAssetsByOwner's "page"
// param is an offset, not a cursor, so pages are independent and can be
// fetched in parallel once we know page 1 was full. This bounds worst-case
// latency/quota for a degenerate wallet (confirmed live during QA: a known
// spam-magnet address had 6,000+ raw assets across 7 pages) without making
// every ordinary wallet pay for pagination it doesn't need.
const MAX_PAGES = 5;

async function fetchPage(
  ownerAddress: string,
  apiKey: string,
  page: number,
): Promise<HeliusAsset[]> {
  const response = await fetch(HELIUS_RPC_URL(apiKey), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: "ltse-wallet-scan",
      method: "getAssetsByOwner",
      params: {
        ownerAddress,
        page,
        limit: PAGE_LIMIT,
        displayOptions: { showFungible: true, showNativeBalance: true },
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`Helius request failed: ${response.status}`);
  }

  const data = (await response.json()) as HeliusGetAssetsByOwnerResponse;
  if (data.error) {
    throw new Error(`Helius error: ${data.error.message ?? "unknown"}`);
  }

  return data.result?.items ?? [];
}

function toWalletToken(item: HeliusAsset): WalletToken {
  const tokenInfo = item.token_info ?? {};
  const decimals = tokenInfo.decimals ?? 0;
  const rawBalance = tokenInfo.balance ?? 0;
  const balance = decimals > 0 ? rawBalance / 10 ** decimals : rawBalance;
  const priceUsd = tokenInfo.price_info?.price_per_token ?? null;

  return {
    mint: item.id,
    tokenProgram: tokenInfo.token_program ?? "unknown",
    balance,
    decimals,
    symbol: item.content?.metadata?.symbol ?? tokenInfo.symbol ?? null,
    name: item.content?.metadata?.name ?? null,
    logoUri: item.content?.links?.image ?? null,
    priceUsd,
    valueUsd: tokenInfo.price_info?.total_price ?? null,
    mintExtensions: item.mint_extensions ?? null,
  };
}

interface HeliusGetAssetResponse {
  result?: HeliusAsset;
  error?: { message?: string };
}

export interface MintMeta {
  mint: string;
  tokenProgram: string;
  decimals: number;
  symbol: string | null;
  name: string | null;
  logoUri: string | null;
  priceUsd: number | null;
}

/**
 * Metadata + Helius-reported price for a single mint, independent of any
 * wallet holding it — the lookup "degen mode" relies on, where a user is
 * checking a token they don't (yet) own.
 */
export async function fetchMintMeta(mint: string, apiKey: string): Promise<MintMeta | null> {
  const response = await fetch(HELIUS_RPC_URL(apiKey), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: "ltse-token-meta",
      method: "getAsset",
      params: { id: mint },
    }),
  });

  if (!response.ok) {
    throw new Error(`Helius request failed: ${response.status}`);
  }

  const data = (await response.json()) as HeliusGetAssetResponse;
  if (data.error) {
    throw new Error(`Helius error: ${data.error.message ?? "unknown"}`);
  }

  const item = data.result;
  if (!item) return null;

  const tokenInfo = item.token_info ?? {};
  return {
    mint,
    tokenProgram: tokenInfo.token_program ?? "unknown",
    decimals: tokenInfo.decimals ?? 0,
    symbol: item.content?.metadata?.symbol ?? tokenInfo.symbol ?? null,
    name: item.content?.metadata?.name ?? null,
    logoUri: item.content?.links?.image ?? null,
    priceUsd: tokenInfo.price_info?.price_per_token ?? null,
  };
}

/**
 * Fetches every fungible token balance (SPL + Token-2022) for a public wallet
 * address, including provider-reported USD prices. Most wallets fit in one
 * Helius DAS call; `truncated: true` means the wallet has more raw assets
 * than MAX_PAGES * PAGE_LIMIT and some were not scanned (blueprint §16 "huge
 * wallet" fixture) — confirmed live: ordinary wallets never hit this, but a
 * known spam-magnet address silently lost ~83% of its tokens before this fix.
 */
export async function fetchWalletFungibleTokens(
  ownerAddress: string,
  apiKey: string,
): Promise<{ tokens: WalletToken[]; truncated: boolean }> {
  const firstPage = await fetchPage(ownerAddress, apiKey, 1);

  let rawItems = firstPage;
  let truncated = false;

  if (firstPage.length === PAGE_LIMIT) {
    // First page is full — there may be more. Pages are independent offsets,
    // so fetch the rest of the capped range in parallel rather than paying
    // one round trip per page sequentially.
    const rest = await Promise.all(
      Array.from({ length: MAX_PAGES - 1 }, (_, i) => fetchPage(ownerAddress, apiKey, i + 2)),
    );

    for (const page of rest) {
      rawItems = rawItems.concat(page);
      if (page.length < PAGE_LIMIT) break; // found the wallet's true end within the cap
    }

    const lastFetchedPage = rest[rest.length - 1];
    if (lastFetchedPage && lastFetchedPage.length === PAGE_LIMIT) {
      truncated = true; // even the last page in our cap was full — more may exist
    }
  }

  const tokens = rawItems
    .filter((item) => item.interface === "FungibleToken" || item.interface === "FungibleAsset")
    .map(toWalletToken);

  return { tokens, truncated };
}
