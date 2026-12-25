import { useMemo } from "react";
import { useLocation, useNavigate } from "react-router";
import RailNav from "./RailNav";
import NavPanel from "./NavPanel";
import { getCurrentUser } from "../../utils/auth";
import { shellSpaces, spaceForPath, ShellSpace } from "../../config/shellNav";

/**
 * The left shell: the dark icon rail (its own rounded chip, 3px gap) plus
 * one contextual panel that butts against the main container so their outer
 * corners align top and bottom. The active space follows the route; clicking
 * a rail space opens its first view, clicking the already-active space
 * toggles the panel. Panel open/closed state is owned by AppShell (it also
 * rounds the main container's left corners when the panel is closed).
 */
export default function LeftSidebar({
  panelOpen,
  onTogglePanel,
  onOpenPanel,
}: {
  panelOpen: boolean;
  onTogglePanel: () => void;
  onOpenPanel: () => void;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const user = getCurrentUser();

  const spaces = useMemo(() => shellSpaces(user), [user]);
  const activeSpace = spaceForPath(spaces, location.pathname);

  function pick(space: ShellSpace) {
    if (space.id === activeSpace.id) {
      onTogglePanel();
      return;
    }
    onOpenPanel();
    const items = space.sections.flatMap((s) => s.items);
    // My HR opens on the person's own dashboard; its first listed item can be Approvals, which sits outside the My HR space.
    const first = (space.id === "personal" && items.find((i) => i.id === "my-dashboard")) || items[0];
    if (first) navigate(first.path);
  }

  return (
    <div className="h-full flex shrink-0">
      <RailNav spaces={spaces} activeId={activeSpace.id} onPick={pick} panelOpen={panelOpen} onTogglePanel={onTogglePanel} />
      <div
        className={`h-full overflow-hidden transition-[width,margin] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          panelOpen ? "w-[224px]" : "w-0"
        }`}
        style={{ marginRight: panelOpen ? "var(--shell-gap, 2px)" : 0 }}
      >
        <NavPanel space={activeSpace} />
      </div>
    </div>
  );
}
