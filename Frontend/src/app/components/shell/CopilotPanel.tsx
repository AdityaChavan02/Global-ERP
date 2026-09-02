import { X } from "lucide-react";
import Chat from "../chat";

export default function CopilotPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <div
      className={`shrink-0 border-l border-border bg-card overflow-hidden transition-[width] duration-300 ease-in-out ${
        open ? "w-[420px]" : "w-0"
      }`}
    >
      <div className="w-[420px] h-full flex flex-col">
        <div className="h-16 shrink-0 border-b border-border flex items-center justify-between px-4">
          <span className="text-label text-foreground">Copilot</span>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-field hover:bg-secondary text-muted-foreground transition-colors duration-fast" aria-label="Close Copilot">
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
