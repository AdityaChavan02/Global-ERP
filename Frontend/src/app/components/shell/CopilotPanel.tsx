import { lazy, Suspense, useEffect } from "react";
import { X } from "lucide-react";
import { useHorizontalResize } from "../ui/useHorizontalResize";

// Lazy so the (heavy) chat bundle stays a separate chunk. It was also a
// static import here, which pulled the whole thing into the shell chunk and
// defeated the route-level code split (Vite's INEFFECTIVE_DYNAMIC_IMPORT).
const Chat = lazy(() => import("../chat"));

export default function CopilotPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { width, dragHandleProps } = useHorizontalResize({
    storageKey: "global-erp.copilot.width",
    defaultWidth: 420,
    minWidth: 340,
  });

  // Esc closes the panel (standard for a transient assistant surface).
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <div
      style={{
        width: open ? width : 0,
        marginLeft: open ? "var(--shell-gap, 2px)" : 0,
      }}
      className={`relative shrink-0 h-full bg-card overflow-hidden transition-[width,margin] duration-300 ease-out ${
        open ? "border border-border rounded-md" : ""
      }`}
    >
      {open && (
        <div
          {...dragHandleProps}
          className="absolute left-0 inset-y-0 z-20 w-2 cursor-col-resize group"
        >
          <div className="h-full w-px bg-border transition-colors group-hover:bg-primary/40" />
        </div>
      )}
      <div style={{ width }} className="h-full flex flex-col">
        <button
          onClick={onClose}
          className="absolute top-3 right-3 z-10 w-8 h-8 flex items-center justify-center rounded-field hover:bg-secondary text-muted-foreground transition-colors duration-fast"
          aria-label="Close Copilot"
        >
          <X className="w-4 h-4" />
        </button>
        <div className="flex-1 min-h-0 flex flex-col">
          <Suspense fallback={
            <div className="flex-1 flex items-center justify-center">
              <div className="h-5 w-5 rounded-full border-2 border-border border-t-primary animate-spin" />
            </div>
          }>
            <Chat variant="panel" />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
