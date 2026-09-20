import type { ReactNode } from "react";
import { cn } from "./utils";

/**
 * Wraps a "type here" surface - the AI chat composer, global search, a
 * channel or comment message bar - with one shared accent glow: a soft
 * bloom that rises from the bottom-centre of the field and lifts to full
 * strength on focus. The look is the ChatGPT / Qwen composer treatment,
 * done with a blurred radial pseudo-element (see `.glow-field` in
 * aesthetic.css) so it needs no JS and degrades cleanly.
 *
 * Put the bordered input box as the direct child; the glow sits behind it.
 */
export function GlowField({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("glow-field relative isolate", className)}>{children}</div>;
}
