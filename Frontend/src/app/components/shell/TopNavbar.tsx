import { SparkleIcon } from "@phosphor-icons/react";
import ThemeToggle from "../../../theme/ThemeToggle";
import GlobalSearch from "./GlobalSearch";
import NotificationBell from "./NotificationBell";

export default function TopNavbar({ copilotOpen, onToggleCopilot }: { copilotOpen: boolean; onToggleCopilot: () => void }) {
  return (
    <header data-shell-navbar className="relative h-11 shrink-0 border-b border-border bg-card flex items-center gap-3 px-3 sm:px-4">
      <div className="flex-1 flex justify-center">
        <GlobalSearch />
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          onClick={onToggleCopilot}
          data-copilot-active={copilotOpen || undefined}
          className={`flex items-center gap-1.5 px-2.5 h-7 rounded-field text-label transition-colors duration-fast ${
            copilotOpen ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-secondary"
          }`}
        >
          <SparkleIcon size={15} weight={copilotOpen ? "fill" : "regular"} />
          <span className="hidden sm:inline">Copilot</span>
        </button>
        <ThemeToggle />
        <NotificationBell />
      </div>
    </header>
  );
}
