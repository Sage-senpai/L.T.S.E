# LTSE — Story & Submission Content

Narrative material for the Superteam x CoinGecko Long Tail hackathon submission
(Consumer Apps track, deadline 15 Dec 2026 23:59 UTC). Keep this in sync with the
product's own wording rules: never "safe", "guaranteed", or "certain".

## Origin story (README / pitch section)

Every Solana wallet is full of tokens nobody asked for and nobody understands. A
holder sees a balance and a price, but not whether the liquidity under that token is
draining, whether the mint authority was quietly left switched on, or whether the
"volume" is three wallets trading with each other. We built LTSE because the risk in
long-tail tokens isn't hidden in some dashboard you'd have to go looking for — it's
sitting in your wallet right now, and nothing there tells you so. So instead of
building another screener people have to remember to check, we put a badge on every
token you already hold: green, yellow, red, or grey. Grey matters as much as the
rest — it's LTSE admitting it doesn't have enough evidence yet, rather than guessing.
That's the whole premise: show people what's true about what they hold, say plainly
when it isn't known yet, and keep a record so the badges can be checked against
reality later.

## X / Twitter posts

**Early build:**
> Day 2 of #LongTailHackathon: wallet scan is live — one call pulls every fungible
> token (SPL + Token-2022) with balances. Next up: joining CoinGecko's on-chain data
> so every token gets evidence, not just a price. Building with @coingecko_api
> @superteam

**Mid-build:**
> Badges are rendering off real data now. 4 states: healthy, mixed, high-risk, and —
> importantly — "not enough data." We'd rather tell you we don't know yet than guess
> green. That honesty is the product. #LongTailHackathon @coingecko_api @superteam

**Submission day:**
> Shipped: LTSE scans your Solana wallet and puts an evidence-backed health badge on
> every token you hold — liquidity, authority flags, freshness, all traceable. Every
> badge gets logged and checked against outcomes later. Submitted to
> #LongTailHackathon @coingecko_api @superteam

## Demo voiceover script (~75s)

"This is LTSE — a health signal for every token already in your wallet. [0:00–0:10]
I'll paste a public Solana address — no connection required, nothing to approve.
[0:10–0:20] And here are the holdings: each token gets a badge — green for healthy
signals, yellow for mixed, red for high detected risk, and grey when we genuinely
don't have enough evidence yet. Notice grey isn't a failure state — it's LTSE
refusing to guess. [0:20–0:35] Let's sort by attention needed — this isn't
alphabetical, it's exposure-weighted, so the token that's both risky *and* a big
part of this wallet rises to the top. [0:35–0:45] Opening this one: here's the
evidence — liquidity trend, security flags straight from on-chain data, when it was
last checked, and how confident we are in that number. [0:45–1:00] Now watch what
happens when liquidity drops sharply — the badge flips to red in real time, and the
reason is logged with a timestamp, not just a color change. [1:00–1:10] Tapping
'Explain this badge' gives a plain-language summary grounded only in the evidence
you just saw — no fabricated numbers. [1:10–1:20] And every single badge we issue
gets written to an assessment ledger, so a week from now we can check whether red
tokens actually behaved worse than green ones. That's LTSE: not a prediction, a
record."

## Closing statement (submission)

LTSE is not a token screener wearing a new skin — it doesn't ask users to browse a
discovery feed of tokens they don't hold. It starts from the one list every Solana
user already has: their own wallet. The badge, the evidence drawer, and the
assessment ledger exist to make an otherwise opaque long-tail market legible at the
exact moment someone is looking at what they own, with every claim traceable to its
source, its timestamp, and the confidence behind it — and with an honest grey state
built in for when the evidence simply isn't there yet. We built the scan, the
evidence, and the accountability loop first, deliberately leaving prediction for
later, because a trustworthy signal has to be checkable before it can be believed.
