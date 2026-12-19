import { ChevronsRight, ChevronsLeft } from "lucide-react";
import { ShellSpace } from "../../config/shellNav";
import { unreadLabel, useChatUnread } from "../../hooks/useChatUnread";

/**
 * The dark icon rail. Sits below the navbar as a rounded chip with a small
 * gap, the same height as the main container. A double-arrow at the top
 * opens / closes the contextual panel; then one button per space - a plain
 * white glyph and white label. Hover (and the active item) slide a thin
 * white rule across the bottom edge; no tile, no ring, no static bar. The
 * "My HR" space is pinned to the foot, separated by a hairline (the account
 * menu now lives in the top bar).
 */
function RailButton({
  space,
  active,
  onPick,
}: {
  space: ShellSpace;
  active: boolean;
  onPick: (space: ShellSpace) => void;
}) {
  const Icon = space.Icon;
  const unread = useChatUnread(space.id === "chat");
  return (
    <button
      onClick={() => onPick(space)}
      title={space.label}
      aria-current={active ? "page" : undefined}
      className="group relative w-full flex flex-col items-center gap-0.5 pt-1.5 pb-1"
    >
      {space.id === "chat" && unread > 0 && (
        <span aria-label={`${unread} unread`} className="absolute right-1 top-0.5 z-10 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-crit px-1 text-caption font-bold !text-white">{unreadLabel(unread)}</span>
      )}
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
}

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
  const lowIds = ["help"];
  const scrollSpaces = spaces.filter((s) => s.id !== "personal" && s.id !== "settings" && !lowIds.includes(s.id));
  const lowSpaces = spaces.filter((s) => lowIds.includes(s.id));
  const personalSpace = spaces.find((s) => s.id === "settings");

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
        {scrollSpaces.map((space) => (
          <RailButton key={space.id} space={space} active={space.id === activeId} onPick={onPick} />
        ))}
      </div>

      {lowSpaces.length > 0 && (
        <div className="shrink-0 w-full flex flex-col items-center gap-1">
          {lowSpaces.map((space) => (
            <RailButton key={space.id} space={space} active={space.id === activeId} onPick={onPick} />
          ))}
        </div>
      )}

      {personalSpace && (
        <div className="shrink-0 w-full flex flex-col items-center border-t border-white/10 pt-2">
          <RailButton space={personalSpace} active={personalSpace.id === activeId} onPick={onPick} />
        </div>
      )}
    </nav>
  );
}
