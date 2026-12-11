"use client";

import type { DrawerHolding } from "../TokenDrawer";

type Badge = DrawerHolding["badge"];

export interface WalletSummary {
  totalValueUsd: number | null;
  badgeCounts: Record<Badge, number>;
  valueWeightedMarketHealth: number | null;
  coverageByValue: number;
}

const BADGE_LABEL: Record<Badge, string> = {
  green: "healthy signals observed",
  yellow: "mixed or limited evidence",
  red: "high detected risk",
  grey: "not enough evidence",
};

const ALL_BADGES: Badge[] = ["red", "yellow", "grey", "green"];

const BADGE_BAR_COLOR: Record<Badge, string> = {
  green: "bg-emerald-500",
  yellow: "bg-amber-500",
  red: "bg-red-500",
  grey: "bg-zinc-400 dark:bg-zinc-600",
};

/**
 * Wallet-level rollup of the per-token headline indicators — handoff v1.0
 * §8 extended to the wallet view. Weighted by USD value server-side
 * (buildWalletSummary), so this just renders numbers already computed.
 * Shared between the manual-address scan form and the connected-wallet
 * portfolio view so both paths show the same summary.
 */
export function WalletSummaryCard({ summary }: { summary: WalletSummary }) {
  const totalCount = ALL_BADGES.reduce((s, b) => s + summary.badgeCounts[b], 0);

  return (
    <div className="rounded border border-zinc-200 p-3 text-sm dark:border-zinc-800">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-medium">
          {summary.totalValueUsd != null
            ? `$${summary.totalValueUsd.toLocaleString(undefined, { maximumFractionDigits: 2 })} total`
            : "Total value unavailable"}
        </span>
        <span className="text-xs text-zinc-500">
          Wallet Market Health{" "}
          {summary.valueWeightedMarketHealth != null
            ? `${summary.valueWeightedMarketHealth.toFixed(0)}/100`
            : "— not enough priced holdings"}
          {summary.valueWeightedMarketHealth != null &&
            ` · covers ${Math.round(summary.coverageByValue * 100)}% of value`}
        </span>
      </div>
      {totalCount > 0 && (
        <div className="mt-2 flex h-1.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-900">
          {ALL_BADGES.map((b) =>
            summary.badgeCounts[b] > 0 ? (
              <div
                key={b}
                title={`${summary.badgeCounts[b]} ${BADGE_LABEL[b]}`}
                className={BADGE_BAR_COLOR[b]}
                style={{ width: `${(summary.badgeCounts[b] / totalCount) * 100}%` }}
              />
            ) : null,
          )}
        </div>
      )}
    </div>
  );
}
