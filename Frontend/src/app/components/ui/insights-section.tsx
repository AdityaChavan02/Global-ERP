import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

/**
 * The insights block that sits at the top of a page: no border, no background, a small arrow at the top right that
 * folds it away so only the table is left. The choice is remembered per `id` on this device.
 */
export function InsightsSection({ id, title = "Insights", children }: { id: string; title?: string; children: ReactNode }) {
  const key = `insights.${id}`;
  const [open, setOpen] = useState(() => {
    try { return localStorage.getItem(key) !== "closed"; } catch { return true; }
  });
  const toggle = () => {
    setOpen((o) => {
      try { localStorage.setItem(key, o ? "closed" : "open"); } catch { /* private mode */ }
      return !o;
    });
  };
  return (
    <section aria-label={title} className="min-w-0">
      <div className="flex items-center justify-between">
        <h2 className="text-heading font-semibold text-foreground">{title}</h2>
        <button type="button" onClick={toggle} aria-expanded={open} aria-label={open ? `Hide ${title}` : `Show ${title}`}
          className="flex h-8 w-8 items-center justify-center rounded-field text-muted-foreground hover:bg-muted hover:text-foreground">
          <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${open ? "" : "-rotate-90"}`} />
        </button>
      </div>
      <div className={`grid transition-[grid-template-rows] duration-200 ease-out ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
        <div className="min-h-0 overflow-hidden">
          <div className="pt-3 pb-1">{children}</div>
        </div>
      </div>
    </section>
  );
}
