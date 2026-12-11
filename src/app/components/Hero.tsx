"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { MagneticButton } from "./MagneticButton";
import { ExplodedStack, ExplodedStackMobile } from "./ExplodedStack";
import { smoothScrollToId } from "./scroll";

const EASE_OUT_QUINT = [0.23, 1, 0.32, 1] as const;

// Cycles the hero verb so the headline reads as a live terminal running
// through what LTSE actually does to a wallet, not a single static claim.
const SCAN_VERBS = ["scan", "read", "view", "see"] as const;

// Plain CSS-transition crossfade rather than Framer Motion's AnimatePresence:
// AnimatePresence's exit animation was observed getting stuck at ~0.001
// opacity for most of each cycle instead of completing (verified via computed
// style sampling), leaving the verb invisible nearly the whole time. A
// manual fade-out/swap-text/fade-in state machine sidesteps that entirely.
function ScanningVerb() {
  const shouldReduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (shouldReduceMotion) return;
    const id = setInterval(() => {
      setFading(true);
      setTimeout(() => {
        setIndex((i) => (i + 1) % SCAN_VERBS.length);
        setFading(false);
      }, 180);
    }, 2200);
    return () => clearInterval(id);
  }, [shouldReduceMotion]);

  if (shouldReduceMotion) return <span>{SCAN_VERBS[0]}</span>;

  return (
    <span className="relative inline-block align-top">
      <span
        className={`inline-block transition-opacity duration-150 ${fading ? "opacity-0" : "opacity-100"}`}
      >
        {SCAN_VERBS[index]}
      </span>
      {/* Reserves width for the longest verb so the rest of the line never reflows. */}
      <span aria-hidden className="invisible absolute left-0 top-0">
        {[...SCAN_VERBS].sort((a, b) => b.length - a.length)[0]}
      </span>
    </span>
  );
}

export function Hero() {
  return (
    <section className="relative flex flex-col gap-8 overflow-hidden px-8 pb-10 pt-16 md:pb-16 md:pt-24">
      <div aria-hidden className="scan-grid pointer-events-none absolute inset-0 -z-10" />
      <div className="mx-auto grid w-full max-w-5xl gap-10 md:grid-cols-[minmax(0,1fr)_380px] md:items-center">
      <div className="flex w-full flex-col gap-6">
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3 }}
          className="font-mono text-[12px] text-zinc-500 dark:text-zinc-500"
        >
          // solana &middot; read-only &middot; no signature required
        </motion.p>

        <motion.h1
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: EASE_OUT_QUINT }}
          className="text-left font-mono text-4xl leading-[1.15] tracking-tight text-zinc-900 md:text-[2.75rem] dark:text-zinc-50"
        >
          <span className="text-zinc-400 dark:text-zinc-500">$</span> <ScanningVerb />{" "}
          <span className="text-emerald-600 dark:text-emerald-400">--wallet</span>
          <span className="terminal-caret ml-1 inline-block h-[1em] w-[2px] translate-y-[2px] bg-zinc-900 align-middle dark:bg-zinc-50" />
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1, ease: EASE_OUT_QUINT }}
          className="max-w-md text-[15px] leading-relaxed text-zinc-500 dark:text-zinc-400"
        >
          Paste a public address. LTSE reads every token&apos;s on-chain security
          and liquidity signals, live, and tells you what&apos;s actually worth a
          second look.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.2, ease: EASE_OUT_QUINT }}
        >
          <MagneticButton
            onClick={() => smoothScrollToId("scanner")}
            className="rounded-sm border border-zinc-900 bg-zinc-900 px-5 py-2.5 font-mono text-[13px] text-zinc-50 transition-colors hover:bg-zinc-700 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
          >
            jump to scanner &darr;
          </MagneticButton>
        </motion.div>

        <ExplodedStackMobile />
      </div>

      <ExplodedStack />
      </div>
    </section>
  );
}

const BADGES = [
  {
    tag: "OK",
    label: "Healthy signals observed",
    color: "text-emerald-600 dark:text-emerald-400",
    border: "border-emerald-600/40 dark:border-emerald-400/30",
    desc: "No critical flags. Liquidity, security, and recent trading activity all check out.",
  },
  {
    tag: "WARN",
    label: "Mixed or limited evidence",
    color: "text-amber-600 dark:text-amber-400",
    border: "border-amber-600/40 dark:border-amber-400/30",
    desc: "Low liquidity, zero trading in 24h, or data that's gone stale. Worth a second look, not a red flag.",
  },
  {
    tag: "CRIT",
    label: "High detected risk",
    color: "text-red-600 dark:text-red-400",
    border: "border-red-600/40 dark:border-red-400/30",
    desc: "Mint or freeze authority enabled, a concerning Token-2022 extension, or a liquidity collapse. A critical flag always wins.",
  },
  {
    tag: "N/A",
    label: "Not enough evidence",
    color: "text-zinc-500 dark:text-zinc-400",
    border: "border-zinc-400/40 dark:border-zinc-600/40",
    desc: "An established asset we don't score, suspected spam, or a provider outage. Never guessed as healthy or risky.",
  },
] as const;

export function BadgeLegend() {
  return (
    <section aria-label="How LTSE badges work" className="mx-auto flex max-w-2xl flex-col px-8 pb-14 md:pb-24">
      <p className="mb-3 font-mono text-[12px] text-zinc-500 dark:text-zinc-500 md:mb-4">// badge reference</p>
      <div className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
        {BADGES.map((b, i) => (
          <motion.div
            key={b.tag}
            initial={{ opacity: 0, x: -12 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ duration: 0.4, delay: i * 0.05, ease: EASE_OUT_QUINT }}
            className={`flex gap-4 border-l-2 py-3 pl-4 md:py-5 ${b.border}`}
          >
            <span className={`shrink-0 font-mono text-[12px] font-medium ${b.color}`}>
              [{b.tag}]
            </span>
            <div className="flex flex-col gap-1">
              <h3 className="text-[15px] font-medium tracking-tight text-zinc-900 dark:text-zinc-100">
                {b.label}
              </h3>
              <p className="text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">{b.desc}</p>
            </div>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
