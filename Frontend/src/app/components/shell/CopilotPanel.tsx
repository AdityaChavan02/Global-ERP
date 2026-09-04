import { X } from "lucide-react";
import Chat from "../chat";
import { useHorizontalResize } from "../ui/useHorizontalResize";

export default function CopilotPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { width, dragHandleProps } = useHorizontalResize({
    storageKey: "globalerp.copilot.width",
    defaultWidth: 420,
    minWidth: 340,
  });

  return (
    <div
      style={{
        width: open ? width : 0,
        boxShadow: open ? "var(--shadow-drawer-left)" : "none",
      }}
      className="relative shrink-0 bg-card overflow-hidden transition-[width] duration-300 ease-out"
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
        <div className="h-16 shrink-0 border-b border-border flex items-center justify-between px-4">
          <span className="text-label text-foreground">Copilot</span>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-field hover:bg-secondary text-muted-foreground transition-colors duration-fast"
            aria-label="Close Copilot"
          >
            <X size={16} />
          </button>
        </div>
        <div className="flex-1 min-h-0 flex flex-col">
          <Chat variant="panel" />
        </div>
      </div>
    </div>
  );
}
