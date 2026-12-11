"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { truncateDisplay } from "@/lib/display";
import type { ScoreTraces } from "@/lib/scoreTraces";
import type { HeadlineIndicators } from "@/lib/headlineIndicators";
import { TokenHealthRing } from "./TokenHealthRing";

export interface DrawerHolding {
  mint: string;
  symbol: string | null;
  name: string | null;
  balance: number;
  priceUsd: number | null;
  valueUsd: number | null;
  tokenClass: string;
  badge: "green" | "yellow" | "red" | "grey";
  reasonCodes: string[];
  criticalFlags: string[];
  isStale: boolean;
  coverage: number;
  liquidityChangePct24h: number | null;
  priceChangePct24h?: number | null;
  market: {
    totalLiquidityUsd: number | null;
    volume24hUsd: number | null;
    fdvUsd: number | null;
    launchpadCompleted: boolean | null;
  } | null;
  security: {
    mintAuthorityEnabled: boolean;
    freezeAuthorityEnabled: boolean;
    concerningExtensions: string[];
    tokenProgram: string;
  } | null;
  scoreTraces?: ScoreTraces;
  headline?: HeadlineIndicators;
  badgeAlert?: { fromBadge: string; toBadge: string } | null;
}

interface BadgeEvent {
  assessedAt: string;
  badge: string;
  reasonCodes: string[];
}

const BADGE_LABEL: Record<DrawerHolding["badge"], string> = {
  green: "Healthy signals observed",
  yellow: "Mixed or limited evidence",
  red: "High detected risk",
  grey: "Not enough evidence",
};

function fmtUsd(n: number | null | undefined): string {
  if (n == null) return "unavailable";
  return `$${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

// Handoff v1.0 §9: "Every dimension detail view must include a table ...
// with these columns: parameter; actual observed value; ... parameter score;
// weight; weighted contribution ...". Scoring values are additive evidence —
// badge state above still comes from resolveBadge()'s critical-flag rules.
function DimensionBreakdown({ trace }: { trace: ScoreTraces["liquidityHealth"] }) {
  return (
    <div className="mt-3 first:mt-0">
      <div className="flex items-baseline justify-between">
        <h4 className="text-sm font-medium">{trace.label}</h4>
        <span className="text-xs text-zinc-500">
          {trace.score != null ? `${trace.score.toFixed(0)}/100` : "unavailable"} · coverage{" "}
          {Math.round(trace.coverage * 100)}%
        </span>
      </div>
      <table className="mt-2 w-full text-xs">
        <thead>
          <tr className="text-left text-zinc-400">
            <th className="pb-1 font-normal">Parameter</th>
            <th className="pb-1 font-normal">Observed</th>
            <th className="pb-1 pl-2 text-right font-normal">Score</th>
            <th className="pb-1 pl-2 text-right font-normal">Weight</th>
            <th className="pb-1 pl-2 text-right font-normal">Contribution</th>
          </tr>
        </thead>
        <tbody>
          {trace.parameters.map((p) => (
            <tr
              key={p.id}
              title={p.explanation}
              className="border-t border-zinc-100 text-zinc-700 dark:border-zinc-900 dark:text-zinc-300"
            >
              <td className="py-1 pr-2">{p.label}</td>
              <td className="py-1 pr-2 text-zinc-500">{p.observedValue}</td>
              <td className="py-1 pl-2 text-right tabular-nums">
                {p.score != null ? p.score.toFixed(0) : "—"}
              </td>
              <td className="py-1 pl-2 text-right tabular-nums text-zinc-500">
                {Math.round(p.weight * 100)}%
              </td>
              <td className="py-1 pl-2 text-right tabular-nums">
                {p.contribution != null ? p.contribution.toFixed(1) : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function TokenDrawer({ holding, onClose }: { holding: DrawerHolding; onClose: () => void }) {
  const [history, setHistory] = useState<BadgeEvent[] | null>(null);
  const [historyAvailable, setHistoryAvailable] = useState(true);
  const [explanation, setExplanation] = useState<string | null>(null);
  const [explaining, setExplaining] = useState(false);

  useEffect(() => {
    setHistory(null);
    setExplanation(null);
    fetch(`/api/token/${holding.mint}`)
      .then((r) => r.json())
      .then((d) => {
        setHistory(d.history ?? []);
        setHistoryAvailable(Boolean(d.historyAvailable));
      })
      .catch(() => {
        setHistory([]);
        setHistoryAvailable(false);
      });
  }, [holding.mint]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  async function explain() {
    setExplaining(true);
    try {
      const res = await fetch(`/api/token/${holding.mint}/explain`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          symbol: holding.symbol,
          badge: holding.badge,
          reasonCodes: holding.reasonCodes,
          criticalFlags: holding.criticalFlags,
          tokenClass: holding.tokenClass,
          isStale: holding.isStale,
          coverage: holding.coverage,
          liquidityUsd: holding.market?.totalLiquidityUsd ?? null,
          liquidityChangePct24h: holding.liquidityChangePct24h,
          volume24hUsd: holding.market?.volume24hUsd ?? null,
          priceUsd: holding.priceUsd,
          mintAuthorityEnabled: holding.security?.mintAuthorityEnabled ?? null,
          freezeAuthorityEnabled: holding.security?.freezeAuthorityEnabled ?? null,
          concerningExtensions: holding.security?.concerningExtensions ?? null,
        }),
      });
      const data = await res.json();
      setExplanation(data.explanation ?? "Explanation unavailable right now.");
    } catch {
      setExplanation("Explanation unavailable right now. The provider may be down.");
    } finally {
      setExplaining(false);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <motion.div
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1] }}
        className="flex h-full w-full max-w-md flex-col gap-4 overflow-y-auto bg-white p-6 shadow-[0_0_48px_-12px_rgba(0,0,0,0.3)] dark:bg-zinc-950 dark:shadow-[0_0_64px_-8px_rgba(0,0,0,0.8)]"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`${truncateDisplay(holding.symbol) ?? holding.mint.slice(0, 6)} details`}
      >
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-xl font-semibold">
              {truncateDisplay(holding.symbol) ?? holding.mint.slice(0, 6)}
            </h2>
            <p className="text-xs text-zinc-500">{truncateDisplay(holding.name, 60)}</p>
            <p className="mt-1 font-mono text-[10px] text-zinc-400">{holding.mint}</p>
          </div>
          <button
            onClick={onClose}
            className="rounded-sm text-sm text-zinc-500 hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/40 dark:hover:text-white dark:focus-visible:ring-zinc-100/40"
          >
            Close
          </button>
        </div>

        {holding.badgeAlert && (
          <div className="rounded border border-amber-500/50 bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
            Badge changed from <strong>{holding.badgeAlert.fromBadge}</strong> to{" "}
            <strong>{holding.badgeAlert.toBadge}</strong> since the last check.
          </div>
        )}

        {holding.headline && holding.scoreTraces && (
          <TokenHealthRing
            marketHealth={holding.headline.marketHealth}
            dataConfidence={holding.headline.dataConfidence}
            liquidityHealth={holding.scoreTraces.liquidityHealth}
            securityIntegrity={holding.scoreTraces.securityIntegrity}
            badge={holding.badge}
            priceChangePct24h={holding.priceChangePct24h ?? null}
          />
        )}

        <div className="rounded border border-zinc-200 p-3 dark:border-zinc-800">
          <p className="font-medium">{BADGE_LABEL[holding.badge]}</p>
          {holding.isStale && <p className="text-xs text-amber-600">Data is stale</p>}
          <ul className="mt-1 list-disc pl-4 text-sm text-zinc-600 dark:text-zinc-400">
            {holding.reasonCodes.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-zinc-400">
            Evidence coverage: {Math.round(holding.coverage * 100)}%
          </p>
        </div>

        {holding.tokenClass === "assessable" && (
          <div className="rounded border border-zinc-200 p-3 text-sm dark:border-zinc-800">
            <h3 className="mb-2 font-medium">Market evidence</h3>
            <dl className="grid grid-cols-2 gap-y-1 text-zinc-600 dark:text-zinc-400">
              <dt>Price</dt>
              <dd className="text-right">{fmtUsd(holding.priceUsd)}</dd>
              <dt>Liquidity</dt>
              <dd className="text-right">{fmtUsd(holding.market?.totalLiquidityUsd)}</dd>
              <dt>24h change</dt>
              <dd className="text-right">
                {holding.liquidityChangePct24h != null
                  ? `${holding.liquidityChangePct24h >= 0 ? "+" : ""}${holding.liquidityChangePct24h.toFixed(1)}%`
                  : "tracking started"}
              </dd>
              <dt>24h volume</dt>
              <dd className="text-right">{fmtUsd(holding.market?.volume24hUsd)}</dd>
              <dt>FDV</dt>
              <dd className="text-right">{fmtUsd(holding.market?.fdvUsd)}</dd>
              <dt>Launchpad</dt>
              <dd className="text-right">
                {holding.market?.launchpadCompleted == null
                  ? "n/a"
                  : holding.market.launchpadCompleted
                    ? "Graduated to AMM pool"
                    : "Still on bonding curve"}
              </dd>
            </dl>
            {holding.market?.launchpadCompleted === false && (
              <p className="mt-1 text-xs text-amber-600">
                Hasn&apos;t graduated from its launchpad bonding curve yet. Liquidity is
                typically thinner and less battle-tested than a token on a standard AMM pool.
              </p>
            )}

            <h3 className="mb-2 mt-3 font-medium">Security (on-chain)</h3>
            <dl className="grid grid-cols-2 gap-y-1 text-zinc-600 dark:text-zinc-400">
              <dt>Mint authority</dt>
              <dd className="text-right">
                {holding.security?.mintAuthorityEnabled == null
                  ? "unavailable"
                  : holding.security.mintAuthorityEnabled
                    ? "enabled"
                    : "disabled"}
              </dd>
              <dt>Freeze authority</dt>
              <dd className="text-right">
                {holding.security?.freezeAuthorityEnabled == null
                  ? "unavailable"
                  : holding.security.freezeAuthorityEnabled
                    ? "enabled"
                    : "disabled"}
              </dd>
            </dl>
            {holding.security && holding.security.concerningExtensions.length > 0 && (
              <p className="mt-1 text-xs text-red-600">
                Extensions of concern: {holding.security.concerningExtensions.join(", ")}
              </p>
            )}
          </div>
        )}

        {holding.scoreTraces && (
          <div className="rounded border border-zinc-200 p-3 text-sm dark:border-zinc-800">
            <h3 className="mb-1 font-medium">Score breakdown</h3>
            <p className="mb-1 text-[11px] text-zinc-400">
              Hover a row for its full calculation trace. Rules version{" "}
              {holding.scoreTraces.liquidityHealth.rulesVersion}.
            </p>
            <DimensionBreakdown trace={holding.scoreTraces.liquidityHealth} />
            <DimensionBreakdown trace={holding.scoreTraces.securityIntegrity} />
          </div>
        )}

        <div className="rounded border border-zinc-200 p-3 text-sm dark:border-zinc-800">
          <h3 className="mb-2 font-medium">History</h3>
          {history === null ? (
            <p className="text-zinc-400">Loading…</p>
          ) : !historyAvailable ? (
            <p className="text-zinc-400">
              Persistence isn&apos;t configured yet. History will appear once Supabase is wired up.
            </p>
          ) : history.length === 0 ? (
            <p className="text-zinc-400">Tracking started. Not enough history yet for this token.</p>
          ) : (
            <ul className="flex flex-col gap-1 text-xs text-zinc-600 dark:text-zinc-400">
              {history.map((h, i) => (
                <li key={i}>
                  {new Date(h.assessedAt).toLocaleString()} · {h.badge}
                  {h.reasonCodes[0] ? ` (${h.reasonCodes[0]})` : ""}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded border border-zinc-200 p-3 text-sm dark:border-zinc-800">
          <div className="flex items-center justify-between">
            <h3 className="font-medium">Explain this badge</h3>
            <button
              onClick={explain}
              disabled={explaining}
              className="rounded bg-black px-3 py-1 text-xs font-medium text-white disabled:opacity-40 dark:bg-white dark:text-black"
            >
              {explaining ? "Thinking…" : "Explain"}
            </button>
          </div>
          {explanation && <p className="mt-2 text-zinc-600 dark:text-zinc-400">{explanation}</p>}
        </div>

        <p className="text-[11px] text-zinc-400">
          LTSE is decision support, not a safety guarantee. Data by Coingecko API + Helius + Solana RPC.
        </p>
      </motion.div>
    </motion.div>
  );
}
