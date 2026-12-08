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

/**
 * Fetches every fungible token balance (SPL + Token-2022) for a public wallet
 * address in a single Helius DAS call, including provider-reported USD prices.
 */
export async function fetchWalletFungibleTokens(
  ownerAddress: string,
  apiKey: string,
): Promise<WalletToken[]> {
  const response = await fetch(HELIUS_RPC_URL(apiKey), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: "ltse-wallet-scan",
      method: "getAssetsByOwner",
      params: {
        ownerAddress,
        page: 1,
        limit: 1000,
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

  const items = data.result?.items ?? [];

  return items
    .filter((item) => item.interface === "FungibleToken" || item.interface === "FungibleAsset")
    .map((item): WalletToken => {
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
    });
}
