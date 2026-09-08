import { SidebarSimpleIcon } from "@phosphor-icons/react";
import { useNavigate } from "react-router";
import { ShellSpace } from "../../config/shellNav";
import { getCurrentUser, getUserInitials } from "../../utils/auth";
import UserMenu from "./UserMenu";
import logo from "../../../imports/image-1.png";
import logoDark from "../../../imports/Image-11.png";
import { useTheme } from "../../../theme/use-theme";

/**
 * The permanent 56px icon rail. Always dark (--rail tokens), in both
 * themes. Workspace mark on top, one button per space (icon + micro-label,
 * stacked - the ClickUp rail shape), the panel toggle and the user menu at
 * the bottom.
 */
export default function RailNav({
  spaces,
  activeId,
  onPick,
  panelOpen,
  onTogglePanel,
}: {
  spaces: ShellSpace[];
  activeId: string;
  onPick: (space: ShellSpace) => void;
  panelOpen: boolean;
  onTogglePanel: () => void;
}) {
  const navigate = useNavigate();
  const user = getCurrentUser();
  const { theme } = useTheme();
  const isDark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);

  return (
    <nav className="h-full w-14 shrink-0 bg-rail border-r border-rail-border flex flex-col items-center py-2 gap-1">
      <button
        onClick={() => navigate("/dashboard")}
        className="w-9 h-9 rounded-lg bg-white/95 flex items-center justify-center shrink-0 mb-1 overflow-hidden hover:bg-white transition-colors"
        title="Global-ERP"
      >
        <img src={isDark ? logoDark : logo} alt="Global-ERP" className="w-6 h-6 object-contain" />
      </button>

      <div className="flex-1 flex flex-col items-center gap-0.5 w-full overflow-y-auto scrollbar-none">
        {spaces.map((space) => {
          const Icon = space.Icon;
          const active = space.id === activeId;
          return (
            <button
              key={space.id}
              onClick={() => onPick(space)}
              title={space.label}
              aria-current={active ? "page" : undefined}
              className={`group relative w-full flex flex-col items-center gap-0.5 py-2 rounded-lg transition-colors ${
                active
                  ? "bg-rail-active text-rail-active-foreground"
                  : "text-rail-foreground hover:bg-white/[0.06] hover:text-rail-active-foreground"
              }`}
            >
              {active && <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-rail-accent" />}
              <Icon size={20} weight={active ? "fill" : "regular"} />
              <span className="text-overline normal-case tracking-tight leading-none max-w-full truncate px-0.5">{space.label}</span>
            </button>
          );
        })}
      </div>

      <button
        onClick={onTogglePanel}
        title={panelOpen ? "Collapse sidebar" : "Expand sidebar"}
        className="w-9 h-9 rounded-lg flex items-center justify-center text-rail-muted hover:text-rail-active-foreground hover:bg-white/[0.06] transition-colors shrink-0"
      >
        <SidebarSimpleIcon size={18} weight={panelOpen ? "fill" : "regular"} />
      </button>

      <UserMenu
        trigger={
          <button
            className="w-9 h-9 rounded-full bg-rail-accent text-white flex items-center justify-center text-caption font-semibold shrink-0 hover:opacity-90 transition-opacity"
            title={user?.name ?? "Account"}
          >
            {getUserInitials(user?.name)}
          </button>
        }
      />
    </nav>
  );
}
