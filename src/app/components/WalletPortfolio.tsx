"use client";

import { useEffect, useState } from "react";
import { truncateDisplay } from "@/lib/display";
import type { DrawerHolding } from "../TokenDrawer";
import { WalletSummaryCard, type WalletSummary } from "./WalletSummaryCard";

type Badge = DrawerHolding["badge"];

interface PortfolioResult {
  address: string;
  asOf: string;
  tokenCount: number;
  truncated: boolean;
  holdingsOmitted: number;
  walletSummary: WalletSummary;
  holdings: DrawerHolding[];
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

const BADGE_BORDER: Record<Badge, string> = {
  green: "border-emerald-600/30 dark:border-emerald-400/20",
  yellow: "border-amber-600/30 dark:border-amber-400/20",
  red: "border-red-600/30 dark:border-red-400/20",
  grey: "border-zinc-300 dark:border-zinc-800",
};

const EXPOSURE_WEIGHT: Record<Badge, number> = { red: 1, grey: 0.6, yellow: 0.4, green: 0.1 };

export function WalletPortfolio({
  address,
  onSelect,
}: {
  address: string;
  onSelect: (h: DrawerHolding) => void;
}) {
  const [result, setResult] = useState<PortfolioResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setResult(null);
    fetch("/api/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ address }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) setError(data.error ?? "Couldn't read this wallet");
        else setResult(data);
      })
      .catch(() => {
        if (!cancelled) setError("Network error. The provider may be unavailable.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [address, retryCount]);

  const ranked = result
    ? [...result.holdings].sort(
        (a, b) =>
          (b.valueUsd ?? 0) * EXPOSURE_WEIGHT[b.badge] - (a.valueUsd ?? 0) * EXPOSURE_WEIGHT[a.badge],
      )
    : [];

  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col gap-3 px-8">
      <p className="font-mono text-xs text-zinc-500">// your wallet</p>

      {loading && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-[68px] animate-pulse rounded-sm border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900"
            />
          ))}
        </div>
      )}

      {error && (
        <div className="flex items-center gap-3 font-mono text-sm text-red-600">
          <p>[error] {error}</p>
          <button
            onClick={() => setRetryCount((c) => c + 1)}
            className="shrink-0 rounded-sm border border-red-600/40 px-2 py-0.5 text-xs text-red-600 transition-colors hover:bg-red-600/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600/40"
          >
            retry
          </button>
        </div>
      )}

      {result && ranked.length > 0 && <WalletSummaryCard summary={result.walletSummary} />}

      {result && ranked.length === 0 && (
        <p className="rounded border border-dashed border-zinc-300 p-6 text-center text-sm text-zinc-500 dark:border-zinc-700">
          No fungible tokens found in this wallet.
        </p>
      )}

      {result && ranked.length > 0 && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {ranked.map((h) => (
              <button
                key={h.mint}
                onClick={() => onSelect(h)}
                className={`relative rounded-sm border bg-white p-3 text-left transition-colors hover:bg-zinc-50 dark:bg-zinc-950 dark:hover:bg-zinc-900 ${BADGE_BORDER[h.badge]}`}
              >
                <span
                  title={h.badge}
                  className={`absolute right-2 top-2 font-mono text-[10px] ${BADGE_COLOR[h.badge]}`}
                >
                  [{BADGE_TAG[h.badge]}]
                </span>
                <div className="flex items-center gap-1.5 pr-12 font-medium">
                  {truncateDisplay(h.symbol) ?? h.mint.slice(0, 4) + "…"}
                  {h.badgeAlert && (
                    <span
                      title={`Badge changed from ${h.badgeAlert.fromBadge} to ${h.badgeAlert.toBadge} since last check`}
                      className="rounded-sm bg-amber-500/15 px-1 py-0.5 font-mono text-[9px] font-normal text-amber-600 dark:text-amber-400"
                    >
                      changed
                    </span>
                  )}
                </div>
                <div className="mt-1 text-xs text-zinc-500">
                  {h.balance.toLocaleString(undefined, { maximumFractionDigits: 4 })} units
                  {h.valueUsd != null ? ` · $${h.valueUsd.toFixed(2)}` : ""}
                </div>
              </button>
            ))}
          </div>
          {result.truncated && (
            <p className="text-xs text-amber-600">
              This wallet holds more tokens than we could scan in one pass. You&apos;re seeing a
              partial view, not the full wallet.
            </p>
          )}
        </>
      )}
    </section>
  );
}
