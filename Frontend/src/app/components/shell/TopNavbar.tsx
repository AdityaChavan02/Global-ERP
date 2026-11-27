import { APP_NAME } from "../../config/brand";
import { useEffect, useState } from "react";
import { useLocation, useNavigate, useNavigationType } from "react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { SparkleIcon } from "./RailIcons";
import ThemeToggle from "../../../theme/ThemeToggle";
import GlobalSearch from "./GlobalSearch";
import NotificationBell from "./NotificationBell";
import Breadcrumb from "./Breadcrumb";
import UserMenu from "./UserMenu";
import { Avatar } from "../ui/avatar";
import { getCurrentUser } from "../../utils/auth";

/** Back and forward, either side of the page path. Back is off on the first page; forward is on only after going back. */
function HistoryButtons({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const type = useNavigationType();
  const [forward, setForward] = useState(0);
  const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
  useEffect(() => { if (type !== "POP") setForward(0); }, [location.key, type]);
  const btn = "h-8 w-8 shrink-0 flex items-center justify-center rounded-field text-muted-foreground hover:text-foreground hover:bg-black/[0.05] dark:hover:bg-white/[0.06] transition-colors disabled:opacity-30 disabled:hover:bg-transparent disabled:cursor-default";
  return (
    <div className="flex items-center gap-1 shrink-0 max-w-[40%]">
      <button className={btn} disabled={idx <= 0} onClick={() => { setForward((n) => n + 1); navigate(-1); }} aria-label="Go back" title="Back"><ChevronLeft className="w-4 h-4" /></button>
      <div className="min-w-0 overflow-hidden">{children}</div>
      <button className={btn} disabled={forward <= 0} onClick={() => { setForward((n) => Math.max(0, n - 1)); navigate(1); }} aria-label="Go forward" title="Forward"><ChevronRight className="w-4 h-4" /></button>
    </div>
  );
}

/**
 * Full-width top bar, above the rail. Left: the product wordmark in its
 * own bordered cell, then the workspace / space / page breadcrumb. Centre:
 * global search. Right: the shell actions, then the account menu in its
 * own bordered cell.
 */
export default function TopNavbar({ copilotOpen, onToggleCopilot }: { copilotOpen: boolean; onToggleCopilot: () => void }) {
  const navigate = useNavigate();
  const user = getCurrentUser();

  return (
    <header data-shell-navbar className="relative h-12 shrink-0 border-b border-border bg-card flex items-center gap-3">
      <button
        onClick={() => navigate("/dashboard")}
        title={APP_NAME}
        className="h-full shrink-0 flex items-center px-4 border-r border-border hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors"
      >
        <span style={{ fontFamily: "Squada One, sans-serif", color: "var(--primary)", fontSize: "1.35rem", letterSpacing: "0.03em", lineHeight: 1 }}>
          {APP_NAME}
        </span>
      </button>

      <div className="hidden md:block"><HistoryButtons><Breadcrumb /></HistoryButtons></div>

      <div className="flex-1 hidden md:flex justify-center min-w-0">
        <GlobalSearch />
      </div>
      <div className="flex-1 md:hidden" />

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

      <div className="h-full shrink-0 flex items-center px-3 border-l border-border">
        <UserMenu
          trigger={
            <button
              className="rounded-full transition-opacity hover:opacity-90"
              title={user?.name ?? "Account"}
              aria-label="Account menu"
            >
              <Avatar name={user?.name ?? "Account"} photo={user?.photo} size={32} />
            </button>
          }
        />
      </div>
    </header>
  );
}
