import { useNavigate } from "react-router";
import { ShellSpace } from "../../config/shellNav";
import { getCurrentUser, getUserInitials } from "../../utils/auth";
import { PanelToggleIcon } from "./RailIcons";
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
        className="w-9 h-9 rounded-lg bg-white/95 ring-1 ring-white/10 flex items-center justify-center shrink-0 mb-1 overflow-hidden hover:bg-white transition-colors"
        title="Global-ERP"
      >
        <img src={isDark ? logoDark : logo} alt="Global-ERP" className="w-6 h-6 object-contain" />
      </button>

      <div className="flex-1 flex flex-col items-center gap-1 w-full overflow-y-auto scrollbar-none">
        {spaces.map((space) => {
          const Icon = space.Icon;
          const active = space.id === activeId;
          return (
            <button
              key={space.id}
              onClick={() => onPick(space)}
              title={space.label}
              aria-current={active ? "page" : undefined}
              className={`group relative w-full flex flex-col items-center gap-1 pt-1.5 pb-1 rounded-lg transition-colors ${
                active ? "bg-white/[0.07]" : "hover:bg-white/[0.05]"
              }`}
            >
              {active && <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-white" />}
              <span
                className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 transition-[opacity,box-shadow] ${
                  active ? "opacity-100 shadow-[0_0_0_2px_rgba(255,255,255,0.14)]" : "opacity-80 group-hover:opacity-100"
                }`}
                style={{ backgroundColor: space.color }}
              >
                <Icon size={16} className="text-white" />
              </span>
              <span
                className={`text-overline normal-case tracking-tight leading-none max-w-full truncate px-0.5 ${
                  active ? "text-rail-active-foreground" : "text-rail-foreground group-hover:text-rail-active-foreground"
                }`}
              >
                {space.label}
              </span>
            </button>
          );
        })}
      </div>

      <button
        onClick={onTogglePanel}
        title={panelOpen ? "Collapse sidebar" : "Expand sidebar"}
        className="w-9 h-9 rounded-lg flex items-center justify-center text-rail-muted hover:text-rail-active-foreground hover:bg-white/[0.06] transition-colors shrink-0"
      >
        <PanelToggleIcon size={18} className={panelOpen ? "opacity-100" : "opacity-70"} />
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
