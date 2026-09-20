/**
 * Motion vocabulary - the single source of timing and easing for Framer
 * Motion, kept in lockstep with the CSS tokens in aesthetic.css
 * (--dur-fast/base/slow, --ease-out). Import these instead of hand-typing
 * durations so the whole product moves with one rhythm.
 *
 * Rules:
 * - Only transform and opacity animate. Never width/height/top/left/filter.
 * - Entrances rise a few px and fade. Exits fall and fade.
 * - Choreography is shell -> primary content -> secondary -> list stagger.
 * - Every consumer must honour prefers-reduced-motion (the <Reveal> /
 *   <Stagger> primitives and <MotionConfig reducedMotion="user"> do this;
 *   if you use `motion` directly, gate it with useReducedMotion()).
 */
import type { Transition, Variants } from "motion/react";

export const DUR = { fast: 0.12, base: 0.2, slow: 0.32 } as const;

/** Matches --ease-out: cubic-bezier(0.2, 0.7, 0.2, 1). */
export const EASE_OUT: [number, number, number, number] = [0.2, 0.7, 0.2, 1];
/** For elements that leave - a touch quicker, ease-in feel. */
export const EASE_IN: [number, number, number, number] = [0.4, 0, 1, 1];

export const spring: Transition = { type: "spring", stiffness: 420, damping: 34, mass: 0.9 };

export const fade: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: DUR.base, ease: EASE_OUT } },
  exit: { opacity: 0, transition: { duration: DUR.fast, ease: EASE_IN } },
};

export const fadeRise: Variants = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: { duration: DUR.slow, ease: EASE_OUT } },
  exit: { opacity: 0, y: 6, transition: { duration: DUR.fast, ease: EASE_IN } },
};

export const scaleIn: Variants = {
  hidden: { opacity: 0, y: 4, scale: 0.97 },
  show: { opacity: 1, y: 0, scale: 1, transition: { duration: DUR.base, ease: EASE_OUT } },
  exit: { opacity: 0, y: 4, scale: 0.97, transition: { duration: DUR.fast, ease: EASE_IN } },
};

/** Container that releases its children in sequence. */
export function staggerContainer(stagger = 0.05, delayChildren = 0.04): Variants {
  return {
    hidden: {},
    show: { transition: { staggerChildren: stagger, delayChildren } },
  };
}

/** The child variant a staggerContainer drives. */
export const staggerItem: Variants = fadeRise;
