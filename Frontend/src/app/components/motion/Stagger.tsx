import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { staggerContainer, staggerItem } from "../../lib/motion";

/**
 * A container that releases its <Stagger.Item> children one after another -
 * the "list cascades in" effect. Choreography order: place the most
 * important group first.
 *
 * <Stagger>
 *   <Stagger.Item>...</Stagger.Item>
 *   <Stagger.Item>...</Stagger.Item>
 * </Stagger>
 *
 * Reduced-motion renders everything at once with no movement.
 */
export function Stagger({
  children,
  stagger = 0.05,
  delayChildren = 0.04,
  className,
}: {
  children: ReactNode;
  stagger?: number;
  delayChildren?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      variants={staggerContainer(stagger, delayChildren)}
      initial="hidden"
      animate="show"
    >
      {children}
    </motion.div>
  );
}

function Item({ children, className }: { children: ReactNode; className?: string }) {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className}>{children}</div>;
  return (
    <motion.div className={className} variants={staggerItem}>
      {children}
    </motion.div>
  );
}

Stagger.Item = Item;
