"use client";

import { useRef, useState } from "react";
import { motion, useMotionValue, useSpring, useReducedMotion } from "framer-motion";

/**
 * Card that tilts toward the cursor and illuminates a spotlight border where
 * the cursor is, instead of a flat static border. No-op under
 * prefers-reduced-motion.
 */
export function TiltCard({
  children,
  className,
  tiltAmount = 12,
}: {
  children: React.ReactNode;
  className?: string;
  tiltAmount?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const shouldReduceMotion = useReducedMotion();
  const [spotlight, setSpotlight] = useState({ x: 50, y: 50, active: false });
  const rotateX = useMotionValue(0);
  const rotateY = useMotionValue(0);
  const springRotateX = useSpring(rotateX, { stiffness: 250, damping: 22 });
  const springRotateY = useSpring(rotateY, { stiffness: 250, damping: 22 });

  function handleMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    if (shouldReduceMotion) return;
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    rotateY.set(px * tiltAmount);
    rotateX.set(-py * tiltAmount);
    setSpotlight({ x: (px + 0.5) * 100, y: (py + 0.5) * 100, active: true });
  }

  function handleMouseLeave() {
    rotateX.set(0);
    rotateY.set(0);
    setSpotlight((s) => ({ ...s, active: false }));
  }

  return (
    <motion.div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={
        shouldReduceMotion
          ? undefined
          : { rotateX: springRotateX, rotateY: springRotateY, transformPerspective: 600 }
      }
      className={`relative ${className ?? ""}`}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -inset-px rounded-[inherit] opacity-0 transition-opacity duration-300"
        style={{
          opacity: spotlight.active ? 1 : 0,
          background: `radial-gradient(240px circle at ${spotlight.x}% ${spotlight.y}%, color-mix(in srgb, currentColor 14%, transparent), transparent 70%)`,
        }}
      />
      {children}
    </motion.div>
  );
}
