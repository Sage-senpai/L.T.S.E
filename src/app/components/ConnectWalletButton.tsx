"use client";

import { useEffect, useRef, useState } from "react";
import { useWallet, type Wallet } from "@solana/wallet-adapter-react";

function truncate(address: string): string {
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

export function ConnectWalletButton() {
  const { wallets, wallet, select, connect, disconnect, connecting, connected, publicKey } =
    useWallet();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onClickOutside);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  async function pick(w: Wallet) {
    setError(null);
    setOpen(false);
    try {
      select(w.adapter.name);
    } catch {
      setError("Couldn't reach that wallet. Try again.");
    }
  }

  // select() only stages the adapter — the actual connect() call has to wait
  // until `wallet` in context updates to match, otherwise it fires against
  // the previous (or no) adapter.
  useEffect(() => {
    if (!wallet || connected || connecting) return;
    connect().catch(() => setError("Connection cancelled."));
  }, [wallet, connected, connecting, connect]);

  if (connected && publicKey) {
    return (
      <div className="flex items-center gap-2 font-mono text-[12px]">
        <span className="text-emerald-600 dark:text-emerald-400">{truncate(publicKey.toBase58())}</span>
        <button
          onClick={() => disconnect().catch(() => {})}
          className="rounded-sm border border-zinc-300 px-2 py-1 text-zinc-500 transition-colors hover:border-zinc-400 hover:text-zinc-900 dark:border-zinc-700 dark:text-zinc-400 dark:hover:border-zinc-600 dark:hover:text-zinc-100"
        >
          disconnect
        </button>
      </div>
    );
  }

  const installed = wallets.filter((w) => w.readyState === "Installed");

  return (
    <div ref={rootRef} className="relative font-mono text-[12px]">
      <button
        onClick={() => setOpen((v) => !v)}
        disabled={connecting}
        aria-haspopup="menu"
        aria-expanded={open}
        className="rounded-sm border border-zinc-900 px-3 py-1.5 text-zinc-900 transition-colors hover:bg-zinc-900 hover:text-zinc-50 disabled:opacity-50 dark:border-zinc-100 dark:text-zinc-100 dark:hover:bg-zinc-100 dark:hover:text-zinc-900"
      >
        {connecting ? "connecting…" : "connect wallet"}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-20 mt-2 w-56 rounded-sm border border-zinc-200 bg-white p-1 shadow-[0_12px_32px_-12px_rgba(0,0,0,0.25)] dark:border-zinc-800 dark:bg-zinc-950 dark:shadow-[0_12px_32px_-12px_rgba(0,0,0,0.8)]">
          {installed.length === 0 ? (
            <a
              href="https://phantom.app/"
              target="_blank"
              rel="noreferrer"
              className="block rounded-sm px-3 py-2 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-900"
            >
              no wallet detected — get phantom ↗
            </a>
          ) : (
            installed.map((w) => (
              <button
                key={w.adapter.name}
                onClick={() => pick(w)}
                className="flex w-full items-center gap-2 rounded-sm px-3 py-2 text-left text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={w.adapter.icon} alt="" className="h-4 w-4" />
                {w.adapter.name}
              </button>
            ))
          )}
        </div>
      )}

      {error && <p className="absolute right-0 top-full mt-10 whitespace-nowrap text-red-500">{error}</p>}
    </div>
  );
}
