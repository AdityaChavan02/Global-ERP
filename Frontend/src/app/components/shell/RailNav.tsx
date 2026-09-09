import { ChevronsRight, ChevronsLeft } from "lucide-react";
import { ShellSpace } from "../../config/shellNav";
import { getCurrentUser, getUserInitials } from "../../utils/auth";
import UserMenu from "./UserMenu";

/**
 * The dark icon rail. Sits below the navbar as a rounded chip with a 3px
 * gap, the same height as the main container. A double-arrow at the top
 * opens / closes the contextual panel; then one button per space - a plain
 * white glyph and white label. Hover (and the active item) slide a thin
 * white rule across the bottom edge; no tile, no ring, no static bar.
 * The user menu is pinned to the bottom.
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
    <nav className="h-full w-[51px] shrink-0 rounded-md bg-rail flex flex-col items-center py-2 gap-1.5 overflow-hidden" style={{ marginRight: "var(--shell-gap, 2px)" }}>
      <button
        onClick={onTogglePanel}
        title={panelOpen ? "Collapse sidebar" : "Open sidebar"}
        className="group w-10 h-9 shrink-0 flex items-center justify-center text-white/70 hover:text-white transition-colors"
      >
        {panelOpen ? (
          <ChevronsLeft className="w-5 h-5 transition-transform duration-150 group-hover:-translate-x-0.5" />
        ) : (
          <ChevronsRight className="w-5 h-5 transition-transform duration-150 group-hover:translate-x-0.5 motion-safe:animate-[nudge_1.4s_ease-in-out_infinite]" />
        )}
      </button>

      <div className="flex-1 flex flex-col items-center gap-2 w-full overflow-y-auto scrollbar-none pt-0.5">
        {spaces.map((space) => {
          const Icon = space.Icon;
          const active = space.id === activeId;
          return (
            <button
              key={space.id}
              onClick={() => onPick(space)}
              title={space.label}
              aria-current={active ? "page" : undefined}
              className="group relative w-full flex flex-col items-center gap-0.5 pt-1.5 pb-1"
            >
              {/* bottom edge rule: grows across on hover, stays for the active item */}
              <span
                className={`pointer-events-none absolute bottom-0 inset-x-2 h-px origin-left rounded-full bg-white transition-transform duration-300 ease-[cubic-bezier(0.2,0.7,0.2,1)] ${
                  active ? "scale-x-100" : "scale-x-0 group-hover:scale-x-100"
                }`}
              />
              <span className="w-8 h-8 flex items-center justify-center shrink-0">
                <Icon
                  className={`w-[22px] h-[22px] text-white transition-[filter] duration-150 ${
                    active
                      ? "[filter:drop-shadow(0_0_5px_rgba(56,189,248,0.5))]"
                      : "opacity-90 group-hover:opacity-100 group-hover:[filter:drop-shadow(0_0_6px_rgba(56,189,248,0.55))]"
                  }`}
                />
              </span>
              <span className="text-overline normal-case tracking-tight leading-none max-w-full truncate px-0.5 font-semibold !text-white">
                {space.label}
              </span>
            </button>
          );
        })}
      </div>

      <UserMenu
        trigger={
          <button
            className="mb-[5px] w-[31px] h-[31px] rounded-full bg-rail-accent text-white flex items-center justify-center text-overline tracking-normal normal-case font-semibold shrink-0 hover:opacity-90 transition-opacity"
            title={user?.name ?? "Account"}
          >
            {getUserInitials(user?.name)}
          </button>
        }
      />
    </nav>
  );
}
