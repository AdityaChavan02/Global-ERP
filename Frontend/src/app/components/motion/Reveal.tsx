import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { DUR, EASE_OUT } from "../../lib/motion";

/**
 * One element that fades and rises into place. Use for a page's primary
 * block, a card, a panel - not for every node.
 *
 * `inView` defers the animation until the element scrolls into view (once);
 * the default plays it on mount. Reduced-motion collapses it to a plain
 * appearance with no transform.
 */
export function Reveal({
  children,
  delay = 0,
  y = 8,
  inView = false,
  className,
  as: As = "div",
}: {
  children: ReactNode;
  delay?: number;
  y?: number;
  inView?: boolean;
  className?: string;
  as?: "div" | "section" | "li" | "article" | "header";
}) {
  const reduce = useReducedMotion();
  const MotionTag = motion[As];
  const from = reduce ? { opacity: 0 } : { opacity: 0, y };
  const to = { opacity: 1, y: 0 };
  const transition = { duration: DUR.slow, ease: EASE_OUT, delay };

  return (
    <MotionTag
      className={className}
      initial={from}
      {...(inView
        ? { whileInView: to, viewport: { once: true, margin: "0px 0px -10% 0px" } }
        : { animate: to })}
      transition={transition}
    >
      {children}
    </MotionTag>
  );
}
