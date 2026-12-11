"use client";

import { motion, useReducedMotion } from "framer-motion";
import { TiltCard } from "./TiltCard";

interface Layer {
  tag: string;
  title: string;
  lines: string[];
  color: string;
  z: number;
  x: number;
  y: number;
}

const LAYERS: Layer[] = [
  { tag: "IN", title: "address", lines: ["7xKX...9fZ2", "read-only lookup"], color: "border-zinc-400/50 text-zinc-500", z: 0, x: -70, y: -70 },
  { tag: "01", title: "security", lines: ["mint authority: off", "freeze authority: off"], color: "border-emerald-500/50 text-emerald-600 dark:text-emerald-400", z: 50, x: 55, y: -20 },
  { tag: "02", title: "liquidity", lines: ["$48,120 pooled", "-2.1% / 24h"], color: "border-amber-500/50 text-amber-600 dark:text-amber-400", z: 100, x: -40, y: 40 },
  { tag: "OUT", title: "verdict", lines: ["[OK] healthy signals"], color: "border-zinc-900/60 text-zinc-900 dark:border-zinc-100/50 dark:text-zinc-100", z: 150, x: 60, y: 90 },
];

/**
 * A layered "exploded view" of the scan pipeline: panels that separate
 * along the z-axis to show each stage (address, security check, liquidity
 * check, verdict) as its own layer. Stands in for a product photograph
 * (there's no physical hardware to explode) using the app's own panel
 * language instead of a stock/AI-gradient hero image. Pure mount animation,
 * no scroll-linked MotionValues: mixing an external MotionValue with an
 * animate/initial value on the same transform channel can deadlock
 * Framer Motion's subscription loop, so this keeps x/y/z/rotate entirely
 * inside animate.
 */
export function ExplodedStack() {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) return <ExplodedStackMobile desktopLayout />;

  return (
    <div aria-hidden className="relative hidden h-[360px] w-full select-none md:block" style={{ perspective: 1000 }}>
      {LAYERS.map((l, i) => (
        <motion.div
          key={l.tag}
          initial={{ opacity: 0, x: 0, y: 0, z: 0, rotate: 0 }}
          animate={{ opacity: 1, x: l.x, y: l.y, z: l.z, rotate: (i - 1.5) * 1.5 }}
          transition={{ duration: 0.7, delay: 0.2 + i * 0.12, ease: [0.23, 1, 0.32, 1] }}
          style={{ left: "50%", top: 140 }}
          className="absolute w-60 -translate-x-1/2"
        >
          <TiltCard
            tiltAmount={16}
            className="rounded-sm border bg-white px-4 py-3 font-mono text-[11px] shadow-[0_18px_40px_-16px_rgba(0,0,0,0.25)] dark:bg-zinc-900 dark:shadow-[0_18px_40px_-16px_rgba(0,0,0,0.7)]"
          >
            <div className={`mb-1.5 flex items-center justify-between border-b pb-1.5 ${l.color}`}>
              <span>[{l.tag}]</span>
              <span className="text-zinc-500 dark:text-zinc-500">{l.title}</span>
            </div>
            {l.lines.map((line) => (
              <p key={line} className="text-zinc-600 dark:text-zinc-400">
                {line}
              </p>
            ))}
          </TiltCard>
        </motion.div>
      ))}
    </div>
  );
}

/** Same "exploded view" language as the desktop stack — rotated, shadowed,
 * overlapping cards — just splayed vertically instead of across the z-axis,
 * so narrow screens get a recognizably identical design, not a flattened
 * fallback. No perspective transform needed: the overlap and alternating
 * rotation alone read as the same deck. */
export function ExplodedStackMobile({ desktopLayout = false }: { desktopLayout?: boolean }) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <div className={`flex flex-col ${desktopLayout ? "" : "md:hidden"}`}>
      {LAYERS.map((l, i) => (
        <motion.div
          key={l.tag}
          initial={shouldReduceMotion ? false : { opacity: 0, y: 16, rotate: 0 }}
          animate={{
            opacity: 1,
            y: 0,
            rotate: shouldReduceMotion ? 0 : (i % 2 === 0 ? -1 : 1) * 1.5,
          }}
          transition={{ duration: 0.5, delay: shouldReduceMotion ? 0 : 0.1 + i * 0.1, ease: [0.23, 1, 0.32, 1] }}
          className={`relative w-[86%] ${i % 2 === 0 ? "self-start" : "self-end"} ${i === 0 ? "" : "-mt-3"}`}
          style={{ zIndex: i }}
        >
          <TiltCard
            tiltAmount={10}
            className={`rounded-sm border bg-white px-4 py-3 font-mono text-[11px] shadow-[0_12px_28px_-14px_rgba(0,0,0,0.25)] dark:bg-zinc-900 dark:shadow-[0_12px_28px_-14px_rgba(0,0,0,0.7)] ${l.color}`}
          >
            <div className="mb-1.5 flex items-center justify-between border-b border-inherit pb-1.5">
              <span>[{l.tag}]</span>
              <span className="text-zinc-500 dark:text-zinc-500">{l.title}</span>
            </div>
            {l.lines.map((line) => (
              <p key={line} className="text-zinc-600 dark:text-zinc-400">
                {line}
              </p>
            ))}
          </TiltCard>
        </motion.div>
      ))}
    </div>
  );
}
