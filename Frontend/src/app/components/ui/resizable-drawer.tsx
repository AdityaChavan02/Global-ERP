import * as React from "react";
import { X } from "lucide-react";
import { cn } from "./utils";

/**
 * A right-side slide-over panel that the user can widen by dragging its left
 * edge. Width is remembered per `storageKey`. Use in place of a centred
 * modal for detail / form content.
 *
 *   <ResizableDrawer open={!!sel} onClose={() => setSel(null)} title="…">
 *     …content…
 *   </ResizableDrawer>
 */
export function ResizableDrawer({
  open,
  onClose,
  title,
  subtitle,
  headerAction,
  children,
  storageKey = "globalerp.drawer.width",
  minWidth = 420,
  defaultWidth = 640,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
  storageKey?: string;
  minWidth?: number;
  defaultWidth?: number;
  className?: string;
}) {
  const maxWidth = () => (typeof window === "undefined" ? 1200 : Math.min(1400, window.innerWidth - 80));
  const [width, setWidth] = React.useState<number>(() => {
    try {
      const v = Number(localStorage.getItem(storageKey));
      if (v && v >= minWidth) return v;
    } catch { /* ignore */ }
    return defaultWidth;
  });
  const dragging = React.useRef(false);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  React.useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!dragging.current) return;
      const w = Math.max(minWidth, Math.min(maxWidth(), window.innerWidth - e.clientX));
      setWidth(w);
    };
    const onUp = () => {
      if (!dragging.current) return;
      dragging.current = false;
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
      try { localStorage.setItem(storageKey, String(width)); } catch { /* ignore */ }
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [width, minWidth, storageKey]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[200]">
      <div className="absolute inset-0 bg-black/40 animate-in fade-in duration-150" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        style={{ width }}
        className={cn(
          "absolute inset-y-0 right-0 flex flex-col bg-card border-l border-border shadow-overlay max-w-[95vw] animate-in slide-in-from-right duration-200",
          className,
        )}
      >
        {/* drag handle */}
        <div
          onMouseDown={(e) => {
            e.preventDefault();
            dragging.current = true;
            document.body.style.userSelect = "none";
            document.body.style.cursor = "col-resize";
          }}
          className="absolute left-0 inset-y-0 w-1.5 -ml-0.5 cursor-col-resize group z-10"
          title="Drag to resize"
        >
          <div className="h-full w-px mx-auto bg-transparent group-hover:bg-primary/40 transition-colors" />
        </div>

        {(title || headerAction) && (
          <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-3.5 pr-12 shrink-0">
            <div className="min-w-0">
              {title && <div className="text-section text-foreground truncate">{title}</div>}
              {subtitle && <div className="text-caption text-muted-foreground mt-0.5 truncate">{subtitle}</div>}
            </div>
            {headerAction}
          </div>
        )}
        <button
          onClick={onClose}
          className="absolute top-3 right-3 p-1.5 rounded-field text-muted-foreground hover:text-foreground hover:bg-muted transition-colors z-10"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
