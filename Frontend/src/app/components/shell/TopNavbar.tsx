import { useNavigate } from "react-router";
import { SparkleIcon } from "./RailIcons";
import ThemeToggle from "../../../theme/ThemeToggle";
import GlobalSearch from "./GlobalSearch";
import NotificationBell from "./NotificationBell";
import Breadcrumb from "./Breadcrumb";
import { useTheme } from "../../../theme/use-theme";
import logo from "../../../imports/image-1.png";
import logoDark from "../../../imports/Image-11.png";

/**
 * Full-width top bar, above the rail. Left: the workspace / space / page
 * breadcrumb. Centre: global search. Right: the shell actions, then the
 * Global-ERP logo in its own bordered cell.
 */
export default function TopNavbar({ copilotOpen, onToggleCopilot }: { copilotOpen: boolean; onToggleCopilot: () => void }) {
  const navigate = useNavigate();
  const { theme } = useTheme();
  const isDark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);

  return (
    <header data-shell-navbar className="relative h-12 shrink-0 border-b border-border bg-card flex items-center gap-3 pl-3 sm:pl-4">
      <div className="shrink-0 max-w-[38%] overflow-hidden">
        <Breadcrumb />
      </div>

      <div className="flex-1 flex justify-center min-w-0">
        <GlobalSearch />
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          onClick={onToggleCopilot}
          data-copilot-toggle
          data-copilot-active={copilotOpen || undefined}
          className={`flex items-center gap-1.5 px-2.5 h-8 rounded-field text-label transition-colors duration-fast ${
            copilotOpen
              ? "text-primary font-semibold bg-black/[0.05] dark:bg-white/[0.07]"
              : "text-foreground hover:bg-black/[0.04] dark:hover:bg-white/[0.05]"
          }`}
        >
          <SparkleIcon className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Copilot</span>
        </button>
        <ThemeToggle />
        <NotificationBell />
      </div>

      <button
        onClick={() => navigate("/dashboard")}
        title="Global-ERP"
        className="h-full shrink-0 flex items-center px-4 border-l border-border hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors"
      >
        <img src={isDark ? logoDark : logo} alt="Global-ERP" className="h-6 w-auto" />
      </button>
    </header>
  );
}
