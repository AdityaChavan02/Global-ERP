import * as React from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "./utils";
import { useReserveRightPanel } from "../shell/rightPanel";

/**
 * A right-side slide-over panel, drag its left edge to widen. Width is
 * remembered per `storageKey`. Non-modal by design: the screen behind is not
 * dimmed and stays interactive; the panel is separated from it by a deep
 * shadow. Scroll is contained to the panel (no chaining to the page). Use in
 * place of a centred modal for detail / form content.
 *
 *   <ResizableDrawer open={!!sel} onClose={() => setSel(null)} title="..." size="wide">
 *     ...content...
 *   </ResizableDrawer>
 *
 * size: "content" ~ 480px, "regular" ~ 40vw, "wide" ~ 56vw of the area right
 * of the app sidebar. `defaultWidth` overrides it in px.
 */
const SIDEBAR_PX = 264; // left app sidebar + a little gutter
const NAVBAR_H = 48;    // shell top bar (h-12); the drawer clears it

export function ResizableDrawer({
  open,
  onClose,
  title,
  subtitle,
  headerAction,
  children,
  storageKey = "global-erp.drawer.width",
  minWidth = 380,
  defaultWidth,
  size = "regular",
  closeOnClickOutside = true,
  bodyScroll = true,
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
  size?: "content" | "regular" | "wide";
  closeOnClickOutside?: boolean;
  /** false = the drawer body is a fixed-height flex area (the content manages
   *  its own scrolling, e.g. a split edit / activity layout). */
  bodyScroll?: boolean;
  className?: string;
}) {
  const area = () => (typeof window === "undefined" ? 1280 : Math.max(600, window.innerWidth - SIDEBAR_PX));
  const maxWidth = () => (typeof window === "undefined" ? 1200 : Math.max(minWidth, window.innerWidth - 200));
  const preset = () => {
    if (defaultWidth) return defaultWidth;
    if (size === "content") return Math.min(520, area());
    if (size === "wide") return Math.round(area() * 0.58);
    return Math.round(area() * 0.42);
  };

  const [width, setWidth] = React.useState<number>(() => {
    try {
      const v = Number(localStorage.getItem(storageKey));
      if (v && v >= minWidth) return Math.min(v, typeof window !== "undefined" ? window.innerWidth - 200 : v);
    } catch { /* ignore */ }
    return preset();
  });
  const dragging = React.useRef(false);
  const panelRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // Close on a click outside the panel - but stay non-modal (no blocking
  // overlay) and ignore clicks on Radix content portalled out of the panel
  // (a Select / Popover / dropdown opened from inside it).
  React.useEffect(() => {
    if (!open || !closeOnClickOutside) return;
    const onDown = (e: MouseEvent) => {
      if (dragging.current) return;
      const t = e.target as Element | null;
      if (!t || panelRef.current?.contains(t)) return;
      if (t.closest("[data-radix-popper-content-wrapper],[data-radix-portal],[role=menu],[role=listbox],[role=dialog]")) return;
      onClose();
    };
    document.addEventListener("mousedown", onDown, true);
    return () => document.removeEventListener("mousedown", onDown, true);
  }, [open, closeOnClickOutside, onClose]);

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
    // maxWidth is a per-render helper; listing it would re-bind the drag
    // listeners every render for no benefit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, minWidth, storageKey]);

  // Push the shell's main content left while open, same as the Copilot panel.
  useReserveRightPanel(open, width);

  if (!open || typeof document === "undefined") return null;

  // Portalled to <body> so an ancestor with a transform (e.g. the
  // .flow-children settle animation) can't become the containing block for
  // this `position: fixed` panel and drop it into the page flow.
  return createPortal(
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="false"
        style={{
          width,
          top: `calc(${NAVBAR_H}px + var(--shell-gap, 2px))`,
          bottom: "var(--shell-gap, 2px)",
          right: "var(--shell-gap, 2px)",
          maxWidth: "calc(96vw - var(--shell-gap, 2px))",
          boxShadow: "var(--shadow-drawer-left)",
        }}
        className={cn(
          // Sits below the navbar with the same 2px inset + rounded card as
          // the Copilot panel, not flush to the screen edges.
          "fixed z-[200] flex flex-col bg-card border border-border rounded-md overflow-hidden",
          "animate-in slide-in-from-right duration-300 ease-[cubic-bezier(0.2,0.7,0.2,1)]",
          className,
        )}
      >
        <div
          onMouseDown={(e) => {
            e.preventDefault();
            dragging.current = true;
            document.body.style.userSelect = "none";
            document.body.style.cursor = "col-resize";
          }}
          className="absolute left-0 inset-y-0 w-2 cursor-col-resize group z-10"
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

        <div className={bodyScroll ? "flex-1 min-h-0 overflow-y-auto overscroll-contain" : "flex-1 min-h-0 flex"}>{children}</div>
    </div>,
    document.body,
  );
}
