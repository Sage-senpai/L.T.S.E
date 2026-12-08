"use client";

import { motion } from "framer-motion";
import { MagneticButton } from "./MagneticButton";
import { TiltCard } from "./TiltCard";
import { smoothScrollToId } from "./scroll";

const EASE_OUT_QUINT = [0.23, 1, 0.32, 1] as const;

export function Hero() {
  return (
    <section className="flex flex-col items-center gap-6 px-8 pb-20 pt-16 text-center">
      <motion.h1
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: EASE_OUT_QUINT }}
        className="text-4xl font-semibold tracking-tight"
      >
        Know what&apos;s actually in your wallet.
      </motion.h1>
      <motion.p
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.1, ease: EASE_OUT_QUINT }}
        className="max-w-md text-sm text-zinc-500"
      >
        LTSE reads every token&apos;s live on-chain security and liquidity
        signals — no transaction, no signature, just a public address.
      </motion.p>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.2, ease: EASE_OUT_QUINT }}
      >
        <MagneticButton
          onClick={() => smoothScrollToId("scanner")}
          className="rounded-full bg-black px-6 py-3 text-sm font-medium text-white dark:bg-white dark:text-black"
        >
          Scan a wallet ↓
        </MagneticButton>
      </motion.div>
    </section>
  );
}

const BADGES = [
  {
    key: "green",
    label: "Healthy signals observed",
    color: "bg-emerald-500",
    desc: "No critical flags. Liquidity, security, and recent trading activity all check out.",
  },
  {
    key: "yellow",
    label: "Mixed or limited evidence",
    color: "bg-amber-500",
    desc: "Low liquidity, zero trading in 24h, or data that's gone stale — worth a second look, not a red flag.",
  },
  {
    key: "red",
    label: "High detected risk",
    color: "bg-red-500",
    desc: "Mint or freeze authority enabled, a concerning Token-2022 extension, or a liquidity collapse — a critical flag always wins.",
  },
  {
    key: "grey",
    label: "Not enough evidence",
    color: "bg-zinc-400",
    desc: "An established asset we don't score, suspected spam, or a provider outage — never guessed as healthy or risky.",
  },
] as const;

export function BadgeLegend() {
  return (
    <section aria-label="How LTSE badges work" className="mx-auto flex max-w-4xl flex-col gap-20 px-8 pb-24">
      {BADGES.map((b) => (
        <motion.div
          key={b.key}
          initial={{ opacity: 0, y: 48 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-120px" }}
          transition={{ duration: 0.45, ease: EASE_OUT_QUINT }}
          className="flex justify-center"
        >
          <TiltCard className="flex w-full max-w-sm flex-col gap-2 rounded-xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
            <span className={`h-3 w-3 rounded-full ${b.color}`} />
            <h3 className="text-lg font-medium">{b.label}</h3>
            <p className="text-sm text-zinc-500">{b.desc}</p>
          </TiltCard>
        </motion.div>
      ))}
    </section>
  );
}
