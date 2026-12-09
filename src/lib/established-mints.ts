// Native SOL + major stablecoins/LSTs: not scored by the long-tail model (blueprint §4.4).
// Liquid staking tokens legitimately retain mint authority by design (new
// supply is minted on every stake) — without this allowlist entry, the badge
// resolver's blanket "mint authority enabled -> red" rule would flag a
// reputable, widely-held token as high risk, exactly the false-positive the
// blueprint's §4.3 notes warn about. Found live during QA on 2026-12-08:
// JitoSOL got badged red purely for this reason on a real wallet scan.
// IMPORTANT: only add a mint here once its address is verified against a live
// API response or official docs — never from memory. A wrong address here
// would silently exempt an unrelated token from all scoring.
export const ESTABLISHED_MINTS = new Set([
  "So11111111111111111111111111111111111111112", // wrapped SOL
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // USDC
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", // USDT
  "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn", // JitoSOL — verified live via real wallet scan
  // EURC — Circle's regulated Euro stablecoin. Address verified against
  // Circle's official developer docs (developers.circle.com/stablecoins/
  // eurc-contract-addresses), 2026-12-08. Same class of false positive as
  // JitoSOL: a regulated issuer legitimately keeps mint/freeze authority for
  // compliance and redemption, which isn't the risk signal it is for an
  // anonymous long-tail token.
  "HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr", // EURC
]);
