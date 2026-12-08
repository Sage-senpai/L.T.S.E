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
- [x] CoinGecko on-chain join (price, liquidity, volume, launchpad status — verified
      live; `is_honeypot` is NOT available at the Analyst plan tier despite docs
      references, so security data comes from Solana RPC instead, see below)
- [x] Solana RPC security check (mint/freeze authority, Token-2022 extensions of
      concern) — verified live against real mints
- [x] Badge resolver (4 states, evaluation order, critical-flag overrides)
- [x] Holdings UI: badges (colored dots + reason codes), exposure-weighted
      attention ranking
- [x] Token drawer + "Explain this badge" (LLM-optional — falls back to a
      grounded template when `ANTHROPIC_API_KEY` isn't set)
- [x] Assessment ledger writes + badge history — Supabase is live and
      verified writing real rows (tokens, token_classes, metric_snapshots,
      score_history, badge_states, assessment_ledger); degrades gracefully
      to "not configured" if the keys are ever removed
- [x] Filters UI (badge colour, liquidity band, freshness) with hidden-count
      display
- [ ] Liquidity-collapse critical flag needs ~24h of real snapshot history to
      fire for the first time per token — the history clock started on
      2026-12-08, now that Supabase is wired in

Never commit `.env.local` or paste real API keys anywhere outside it — an entry
with leaked keys is disqualified from the hackathon.
