# LTSE — Long-Tailed-Scan-Engine

Wallet-native token health intelligence for Solana. See `docs/STORY.md` for the
pitch and submission narrative, and the project blueprint PDF for the full
product/technical spec.

## Setup

1. `npm install`
2. Copy `.env.local.example` to `.env.local` and fill in:
   - `HELIUS_API_KEY` — https://dashboard.helius.dev
   - `COINGECKO_API_KEY` — from the Long Tail hackathon registration email
   - Supabase project URL + anon key + service role key — https://supabase.com/dashboard
   - `ANTHROPIC_API_KEY` — for the "Explain this badge" LLM layer (server-side only)
3. Run the schema migration in `supabase/migrations/0001_init.sql` against your
   Supabase project (SQL editor, or `supabase db push` if using the CLI).
4. `npm run dev` and open http://localhost:3000

## Status

- [x] Next.js + Tailwind scaffold
- [x] Helius wallet scan (`POST /api/scan`) — returns every fungible token balance
      (SPL + Token-2022) with provider-reported USD price in one call
- [x] Minimal paste-address UI wired to the scan endpoint
- [x] Supabase schema (tokens, token_classes, metric_snapshots, score_history,
      badge_states, assessment_ledger)
- [ ] CoinGecko on-chain join (price history, `is_honeypot`, authorities, GT score)
- [ ] Badge resolver (4 states, evaluation order, critical-flag overrides)
- [ ] Holdings UI: badges, attention ranking, filters
- [ ] Token drawer + "Explain this badge"
- [ ] Assessment ledger writes

Never commit `.env.local` or paste real API keys anywhere outside it — an entry
with leaked keys is disqualified from the hackathon.
