import type { ReactNode } from "react";
import { Lightbulb } from "lucide-react";

/**
 * Explanatory text kept out of the way: a small bulb that shows the text when pointed at (or tapped, on a phone).
 * Use it in place of a paragraph of help text so the page stays uncrowded.
 */
export function Hint({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <span className={`group relative inline-flex ${className}`}>
      <button type="button" aria-label="Help" className="rounded-full p-1 text-muted-foreground hover:text-primary focus:text-primary focus:outline-none">
        <Lightbulb className="h-4 w-4" />
      </button>
      <span role="tooltip" className="invisible absolute right-0 top-full z-[400] mt-1 w-72 max-w-[80vw] rounded-card border border-border bg-popover p-3 text-left text-caption font-normal text-popover-foreground opacity-0 shadow-lg transition-opacity group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100">
        {children}
      </span>
    </span>
  );
}
