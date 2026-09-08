import { ChevronsRight, ChevronsLeft } from "lucide-react";
import { ShellSpace } from "../../config/shellNav";
import { getCurrentUser, getUserInitials } from "../../utils/auth";
import UserMenu from "./UserMenu";

/**
 * The dark icon rail. Sits below the navbar as a rounded chip (2px margin,
 * 1px on the right), the same height as the main container. A double-arrow
 * at the top opens / closes the contextual panel; then one button per space
 * - a bright colour tile with a white glyph and white label, hover lights a
 * neon-blue gloss around the tile. The user menu is pinned to the bottom.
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
  const user = getCurrentUser();

  return (
    <nav className="h-full w-14 shrink-0 m-[2px] mr-[1px] rounded-xl bg-rail flex flex-col items-center py-2 gap-1 overflow-hidden">
      <button
        onClick={onTogglePanel}
        title={panelOpen ? "Collapse sidebar" : "Open sidebar"}
        className="group w-9 h-8 shrink-0 rounded-lg flex items-center justify-center text-white/60 hover:text-white hover:bg-white/[0.07] transition-colors"
      >
        {panelOpen ? (
          <ChevronsLeft className="w-[18px] h-[18px] transition-transform duration-150 group-hover:-translate-x-0.5" />
        ) : (
          <ChevronsRight className="w-[18px] h-[18px] transition-transform duration-150 group-hover:translate-x-0.5 motion-safe:animate-[nudge_1.4s_ease-in-out_infinite]" />
        )}
      </button>

      <div className="flex-1 flex flex-col items-center gap-1.5 w-full overflow-y-auto scrollbar-none pt-0.5">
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
                active ? "bg-white/[0.08]" : "hover:bg-white/[0.04]"
              }`}
            >
              {active && <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-white" />}
              <span
                className={`relative w-7 h-7 rounded-md flex items-center justify-center shrink-0 overflow-hidden transition-shadow duration-150 ${
                  active
                    ? "shadow-[0_0_0_2px_rgba(255,255,255,0.16)]"
                    : "group-hover:shadow-[0_0_0_1.5px_rgba(56,189,248,0.95),0_0_16px_3px_rgba(56,189,248,0.5)]"
                }`}
                style={{ backgroundColor: space.color }}
              >
                <span className="absolute inset-0 rounded-md bg-gradient-to-b from-white/30 via-white/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-150" />
                <Icon size={16} className="relative text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.25)]" />
              </span>
              <span className={`text-overline normal-case tracking-tight leading-none max-w-full truncate px-0.5 ${active ? "text-white" : "text-white/75 group-hover:text-white"}`}>
                {space.label}
              </span>
            </button>
          );
        })}
      </div>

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
