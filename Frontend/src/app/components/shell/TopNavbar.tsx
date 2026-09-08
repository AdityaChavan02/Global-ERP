import { Sparkles } from "lucide-react";
import ThemeToggle from "../../../theme/ThemeToggle";
import GlobalSearch from "./GlobalSearch";
import NotificationBell from "./NotificationBell";
import UserMenu from "./UserMenu";

export default function TopNavbar({ copilotOpen, onToggleCopilot }: { copilotOpen: boolean; onToggleCopilot: () => void }) {
  return (
    <header data-shell-navbar className="relative h-16 shrink-0 border-b border-border bg-card flex items-center gap-4 px-4 sm:px-6">
      <div className="flex-1 flex justify-center">
        <GlobalSearch />
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={onToggleCopilot}
          data-copilot-active={copilotOpen || undefined}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-field text-label transition-colors duration-fast ${
            copilotOpen ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-secondary"
          }`}
        >
          <Sparkles size={16} />
          <span className="hidden sm:inline">Copilot</span>
        </button>
        <ThemeToggle />
        <NotificationBell />
        <UserMenu />
      </div>
    </header>
  );
}
