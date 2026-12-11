"use client";

import { useMemo, useState } from "react";
import { MotionConfig, AnimatePresence } from "framer-motion";
import { useWallet } from "@solana/wallet-adapter-react";
import { TokenDrawer, type DrawerHolding } from "./TokenDrawer";
import { truncateDisplay } from "@/lib/display";
import { Hero, BadgeLegend } from "./components/Hero";
import { StickyNav } from "./components/StickyNav";
import { BackToTop } from "./components/BackToTop";
import { MagneticButton } from "./components/MagneticButton";
import { TiltCard } from "./components/TiltCard";
import { Footer } from "./components/Footer";
import { WalletPortfolio } from "./components/WalletPortfolio";
import { WalletSummaryCard, type WalletSummary } from "./components/WalletSummaryCard";

type Holding = DrawerHolding;
type Badge = Holding["badge"];
type LiquidityBand = "high" | "medium" | "low" | "unavailable";
type Freshness = "fresh" | "stale";

interface ScanResult {
  address: string;
  asOf: string;
  tokenCount: number;
  assessedCount: number;
  truncated: boolean;
  holdingsOmitted: number;
  walletSummary: WalletSummary;
  holdings: Holding[];
}

const BADGE_TAG: Record<Badge, string> = {
  green: "OK",
  yellow: "WARN",
  red: "CRIT",
  grey: "N/A",
};

const BADGE_COLOR: Record<Badge, string> = {
  green: "text-emerald-600 dark:text-emerald-400",
  yellow: "text-amber-600 dark:text-amber-400",
  red: "text-red-600 dark:text-red-400",
  grey: "text-zinc-500 dark:text-zinc-400",
};

const BADGE_LABEL: Record<Badge, string> = {
  green: "healthy signals observed",
  yellow: "mixed or limited evidence",
  red: "high detected risk",
  grey: "not enough evidence",
};

const ALL_BADGES: Badge[] = ["red", "yellow", "grey", "green"];

function liquidityBand(h: Holding): LiquidityBand {
  const liq = h.market?.totalLiquidityUsd;
  if (liq == null) return "unavailable";
  if (liq >= 50_000) return "high";
  if (liq >= 1_000) return "medium";
  return "low";
}

function freshness(h: Holding): Freshness {
  return h.isStale ? "stale" : "fresh";
}

function toggle<T>(set: Set<T>, value: T): Set<T> {
  const next = new Set(set);
  next.has(value) ? next.delete(value) : next.add(value);
  return next;
}

export default function Home() {
  const { connected, publicKey } = useWallet();
  const [mode, setMode] = useState<"wallet" | "token">("wallet");
  const [address, setAddress] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [selected, setSelected] = useState<Holding | null>(null);

  const [badgeFilter, setBadgeFilter] = useState<Set<Badge>>(new Set());
  const [liquidityFilter, setLiquidityFilter] = useState<Set<LiquidityBand>>(new Set());
  const [freshnessFilter, setFreshnessFilter] = useState<Set<Freshness>>(new Set());

  async function scan(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setResult(null);
    setBadgeFilter(new Set());
    setLiquidityFilter(new Set());
    setFreshnessFilter(new Set());
    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Scan failed");
      } else {
        setResult(data);
      }
    } catch {
      setError("Network error. The provider may be unavailable.");
    } finally {
      setLoading(false);
    }
  }

  // "Degen mode": assess one token's mint directly, with no wallet or
  // holding required — opens straight into the same drawer a scanned
  // holding would, since the underlying evidence is identical either way.
  async function lookupToken(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/token/${address.trim()}`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Lookup failed");
      } else {
        setSelected(data);
      }
    } catch {
      setError("Network error. The provider may be unavailable.");
    } finally {
      setLoading(false);
    }
  }

  function onSubmit(e: React.FormEvent) {
    if (mode === "wallet") {
      scan(e);
    } else {
      lookupToken(e);
    }
  }

  // Ranking never hides tokens — it only orders them. Filters are the only
  // thing that hides, and the hidden count is always shown (blueprint §5.3).
  const ranked = useMemo(() => {
    if (!result) return [];
    const weight = { red: 1, grey: 0.6, yellow: 0.4, green: 0.1 } as const;
    return [...result.holdings].sort((a, b) => {
      const scoreA = (a.valueUsd ?? 0) * weight[a.badge];
      const scoreB = (b.valueUsd ?? 0) * weight[b.badge];
      return scoreB - scoreA;
    });
  }, [result]);

  const visible = ranked.filter((h) => {
    if (badgeFilter.size > 0 && !badgeFilter.has(h.badge)) return false;
    if (liquidityFilter.size > 0 && !liquidityFilter.has(liquidityBand(h))) return false;
    if (freshnessFilter.size > 0 && !freshnessFilter.has(freshness(h))) return false;
    return true;
  });
  const hiddenCount = ranked.length - visible.length;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen font-sans">
        <StickyNav />
        <Hero />
        <BadgeLegend />

        {connected && publicKey && (
          <div className="pb-16">
            <WalletPortfolio address={publicKey.toBase58()} onSelect={setSelected} />
          </div>
        )}

        <main id="scanner" className="mx-auto flex max-w-2xl flex-col gap-6 p-8">
        <header className="border-t border-zinc-200 pt-8 dark:border-zinc-800">
          <h1 className="font-mono text-xl tracking-tight">
            LTSE <span className="text-sm font-normal text-zinc-400 dark:text-zinc-500">/lɛt-siː/</span>
          </h1>
          <p className="mt-1 text-sm leading-relaxed text-zinc-500">
            {mode === "wallet"
              ? "Long-Tailed-Scan-Engine. Paste a public Solana address, read-only. No transaction or signature is ever requested. LTSE is decision support, not a safety guarantee."
              : "Degen mode. Paste any token's mint address to see its security and liquidity signals directly — you don't need to hold it."}
          </p>
        </header>

        <div className="flex gap-1 font-mono text-[11px]">
          {(["wallet", "token"] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => {
                setMode(m);
                setError(null);
              }}
              className={`rounded-sm border px-2.5 py-1 transition-colors ${
                mode === m
                  ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                  : "border-zinc-300 text-zinc-600 hover:border-zinc-400 hover:text-zinc-900 dark:border-zinc-700 dark:text-zinc-400 dark:hover:border-zinc-600 dark:hover:text-zinc-100"
              }`}
            >
              {m === "wallet" ? "scan a wallet" : "lookup a token (degen)"}
            </button>
          ))}
        </div>

        <TiltCard tiltAmount={2} className="rounded-sm border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-zinc-950">
          <form onSubmit={onSubmit} className="flex items-center gap-2 p-2">
            <span className="shrink-0 pl-1 font-mono text-sm text-zinc-400 dark:text-zinc-600">$</span>
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder={
                mode === "wallet"
                  ? "paste a public solana wallet address"
                  : "paste a token mint address"
              }
              className="flex-1 bg-transparent py-1.5 font-mono text-sm outline-none placeholder:text-zinc-400 focus-visible:ring-2 focus-visible:ring-zinc-900/40 dark:placeholder:text-zinc-600 dark:focus-visible:ring-zinc-100/40"
            />
            <MagneticButton
              type="submit"
              disabled={loading || !address}
              className="shrink-0 rounded-sm bg-zinc-900 px-4 py-1.5 font-mono text-[13px] text-zinc-50 transition-colors hover:bg-zinc-700 disabled:opacity-40 disabled:hover:bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300 dark:disabled:hover:bg-zinc-100"
            >
              {loading ? (mode === "wallet" ? "scanning…" : "looking up…") : "run"}
            </MagneticButton>
          </form>
        </TiltCard>

        {error && <p className="font-mono text-sm text-red-600">[error] {error}</p>}

        {/* A large wallet can take 10-20s+ to scan (confirmed live: the public
            incinerator address, 3278 tokens, took well over that) — show
            something other than a static button label the whole time. */}
        {loading && !result && mode === "wallet" && (
          <div className="flex flex-col gap-3">
            <div className="h-4 w-64 animate-pulse rounded-sm bg-zinc-100 dark:bg-zinc-900" />
            <div className="h-14 w-full animate-pulse rounded border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900" />
            <div className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 px-2 py-3">
                  <div className="h-3 w-8 animate-pulse rounded-sm bg-zinc-100 dark:bg-zinc-900" />
                  <div className="flex-1">
                    <div className="h-3.5 w-28 animate-pulse rounded-sm bg-zinc-100 dark:bg-zinc-900" />
                    <div className="mt-1.5 h-2.5 w-48 animate-pulse rounded-sm bg-zinc-100 dark:bg-zinc-900" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {mode === "wallet" && result && (
          <div className="flex flex-col gap-3">
            <p className="text-xs text-zinc-500">
              {result.tokenCount} fungible tokens ({result.assessedCount} assessed this
              scan) · data as of {new Date(result.asOf).toLocaleTimeString()} · Data by
              Coingecko API + Helius
            </p>

            <WalletSummaryCard summary={result.walletSummary} />

            {result.truncated && (
              <p className="text-xs text-amber-600">
                This wallet holds more tokens than we could scan in one pass. You&apos;re
                seeing a partial view, not the full wallet.
              </p>
            )}
            {result.holdingsOmitted > 0 && (
              <p className="text-xs text-amber-600">
                {result.holdingsOmitted} additional low-exposure token
                {result.holdingsOmitted === 1 ? "" : "s"} omitted from this view to keep
                it responsive.
              </p>
            )}

            <div className="flex flex-wrap gap-2">
              {ALL_BADGES.map((b) => (
                <button
                  key={b}
                  aria-pressed={badgeFilter.has(b)}
                  onClick={() => setBadgeFilter((s) => toggle(s, b))}
                  className={`rounded-sm border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                    badgeFilter.has(b)
                      ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                      : `border-zinc-300 hover:border-zinc-400 dark:border-zinc-700 dark:hover:border-zinc-600 ${BADGE_COLOR[b]}`
                  }`}
                >
                  [{BADGE_TAG[b]}]
                </button>
              ))}
              <span className="mx-1 w-px self-stretch bg-zinc-300 dark:bg-zinc-700" />
              {(["high", "medium", "low", "unavailable"] as LiquidityBand[]).map((band) => (
                <button
                  key={band}
                  aria-pressed={liquidityFilter.has(band)}
                  onClick={() => setLiquidityFilter((s) => toggle(s, band))}
                  className={`rounded-sm border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                    liquidityFilter.has(band)
                      ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                      : "border-zinc-300 text-zinc-600 hover:border-zinc-400 hover:text-zinc-900 dark:border-zinc-700 dark:text-zinc-400 dark:hover:border-zinc-600 dark:hover:text-zinc-100"
                  }`}
                >
                  {band} liq
                </button>
              ))}
              <span className="mx-1 w-px self-stretch bg-zinc-300 dark:bg-zinc-700" />
              {(["fresh", "stale"] as Freshness[]).map((f) => (
                <button
                  key={f}
                  aria-pressed={freshnessFilter.has(f)}
                  onClick={() => setFreshnessFilter((s) => toggle(s, f))}
                  className={`rounded-sm border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                    freshnessFilter.has(f)
                      ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                      : "border-zinc-300 text-zinc-600 hover:border-zinc-400 hover:text-zinc-900 dark:border-zinc-700 dark:text-zinc-400 dark:hover:border-zinc-600 dark:hover:text-zinc-100"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>

            {hiddenCount > 0 && (
              <p className="text-xs text-zinc-400">
                {hiddenCount} token{hiddenCount === 1 ? "" : "s"} hidden by filters
              </p>
            )}

            {ranked.length === 0 && (
              <p className="rounded border border-dashed border-zinc-300 p-6 text-center text-sm text-zinc-500 dark:border-zinc-700">
                No fungible tokens found in this wallet.
              </p>
            )}
            {ranked.length > 0 && visible.length === 0 && (
              <p className="rounded border border-dashed border-zinc-300 p-6 text-center text-sm text-zinc-500 dark:border-zinc-700">
                All {ranked.length} token{ranked.length === 1 ? "" : "s"} hidden by the
                current filters.
              </p>
            )}

            <ul className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
              {visible.map((h) => (
                <li
                  key={h.mint}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelected(h)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelected(h);
                    }
                  }}
                  className="flex cursor-pointer items-start gap-3 rounded-sm px-2 py-3 transition-colors hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/40 dark:hover:bg-zinc-900 dark:focus-visible:ring-zinc-100/40"
                >
                  <span
                    title={BADGE_LABEL[h.badge]}
                    className={`mt-0.5 shrink-0 font-mono text-[11px] ${BADGE_COLOR[h.badge]}`}
                  >
                    [{BADGE_TAG[h.badge]}]
                  </span>
                  <div className="flex flex-1 flex-col">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 font-medium">
                        {truncateDisplay(h.symbol) ?? h.mint.slice(0, 4) + "…"}
                        {h.badgeAlert && (
                          <span
                            title={`Badge changed from ${h.badgeAlert.fromBadge} to ${h.badgeAlert.toBadge} since last check`}
                            className="rounded-sm bg-amber-500/15 px-1 py-0.5 font-mono text-[9px] font-normal text-amber-600 dark:text-amber-400"
                          >
                            changed
                          </span>
                        )}
                      </span>
                      <div className="text-right text-sm tabular-nums">
                        <div>
                          {h.balance.toLocaleString(undefined, { maximumFractionDigits: 4 })}{" "}
                          units
                        </div>
                        <div className="text-zinc-500">
                          {h.valueUsd != null ? `$${h.valueUsd.toFixed(2)}` : "value unavailable"}
                        </div>
                      </div>
                    </div>
                    <span className="text-xs text-zinc-500">
                      {BADGE_LABEL[h.badge]}
                      {h.isStale && " · stale"}
                      {h.reasonCodes[0] ? ` · ${h.reasonCodes[0]}` : ""}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
        </main>

        <AnimatePresence>
          {selected && (
            <TokenDrawer key={selected.mint} holding={selected} onClose={() => setSelected(null)} />
          )}
        </AnimatePresence>
        <Footer />
        <BackToTop />
      </div>
    </MotionConfig>
  );
}
