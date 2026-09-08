import { useEffect } from "react";
import { X } from "lucide-react";
import Chat from "../chat";
import { useHorizontalResize } from "../ui/useHorizontalResize";

export default function CopilotPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { width, dragHandleProps } = useHorizontalResize({
    storageKey: "globalerp.copilot.width",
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
          <Chat variant="panel" />
        </div>
      </div>
    </div>
  );
}
