"use client";

import { useState } from "react";
import { TokenDrawer, type DrawerHolding } from "./TokenDrawer";

type Holding = DrawerHolding;

interface ScanResult {
  address: string;
  asOf: string;
  tokenCount: number;
  assessedCount: number;
  holdings: Holding[];
}

const BADGE_STYLE: Record<Holding["badge"], string> = {
  green: "bg-emerald-500",
  yellow: "bg-amber-500",
  red: "bg-red-500",
  grey: "bg-zinc-400",
};

const BADGE_LABEL: Record<Holding["badge"], string> = {
  green: "healthy signals observed",
  yellow: "mixed or limited evidence",
  red: "high detected risk",
  grey: "not enough evidence",
};

export default function Home() {
  const [address, setAddress] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [selected, setSelected] = useState<Holding | null>(null);

  async function scan(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setResult(null);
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
      setError("Network error — the provider may be unavailable.");
    } finally {
      setLoading(false);
    }
  }

  const ranked = result
    ? [...result.holdings].sort((a, b) => {
        const weight = { red: 1, grey: 0.6, yellow: 0.4, green: 0.1 } as const;
        const scoreA = (a.valueUsd ?? 0) * weight[a.badge];
        const scoreB = (b.valueUsd ?? 0) * weight[b.badge];
        return scoreB - scoreA;
      })
    : [];

  return (
    <div className="min-h-screen bg-zinc-50 p-8 font-sans dark:bg-black">
      <main className="mx-auto flex max-w-2xl flex-col gap-6">
        <header>
          <h1 className="text-2xl font-semibold tracking-tight">LTSE</h1>
          <p className="text-sm text-zinc-500">
            Long-Tailed-Scan-Engine — paste a public Solana address, read-only.
            No transaction or signature is ever requested. LTSE is decision
            support, not a safety guarantee.
          </p>
        </header>

        <form onSubmit={scan} className="flex gap-2">
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Paste a public Solana wallet address"
            className="flex-1 rounded border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
          />
          <button
            type="submit"
            disabled={loading || !address}
            className="rounded bg-black px-4 py-2 text-sm font-medium text-white disabled:opacity-40 dark:bg-white dark:text-black"
          >
            {loading ? "Scanning…" : "Scan"}
          </button>
        </form>

        {error && <p className="text-sm text-red-600">{error}</p>}

        {result && (
          <div className="flex flex-col gap-3">
            <p className="text-xs text-zinc-500">
              {result.tokenCount} fungible tokens ({result.assessedCount} assessed this
              scan) · data as of {new Date(result.asOf).toLocaleTimeString()} · Data by
              Coingecko API + Helius
            </p>
            <ul className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
              {ranked.map((h) => (
                <li
                  key={h.mint}
                  onClick={() => setSelected(h)}
                  className="flex cursor-pointer items-start gap-3 py-3 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                >
                  <span
                    title={BADGE_LABEL[h.badge]}
                    className={`mt-1 h-3 w-3 shrink-0 rounded-full ring-2 ring-white dark:ring-black ${BADGE_STYLE[h.badge]}`}
                  />
                  <div className="flex flex-1 flex-col">
                    <div className="flex items-center justify-between">
                      <span className="font-medium">
                        {h.symbol ?? h.mint.slice(0, 4) + "…"}
                      </span>
                      <div className="text-right text-sm">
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
                      {h.reasonCodes[0] ? ` — ${h.reasonCodes[0]}` : ""}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </main>

      {selected && <TokenDrawer holding={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
