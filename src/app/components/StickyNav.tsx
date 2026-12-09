"use client";

import { motion, useScroll, useTransform } from "framer-motion";
import { smoothScrollToId } from "./scroll";
import { ConnectWalletButton } from "./ConnectWalletButton";

export function StickyNav() {
  const { scrollY } = useScroll();
  const shadowOpacity = useTransform(scrollY, [0, 120], [0, 1]);

  return (
    <div className="sticky top-0 z-40 bg-zinc-50/90 backdrop-blur dark:bg-black/90">
      <header className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-8 py-3">
        <span className="text-sm font-semibold tracking-tight">LTSE</span>
        <div className="flex items-center gap-4">
          <button
            onClick={() => smoothScrollToId("scanner")}
            className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
          >
            Scan a wallet →
          </button>
          <ConnectWalletButton />
        </div>
      </header>
      <motion.div style={{ opacity: shadowOpacity }} className="h-px bg-zinc-200 dark:bg-zinc-800" />
    </div>
  );
}
