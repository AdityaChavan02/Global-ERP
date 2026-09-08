import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import RailNav from "./RailNav";
import NavPanel from "./NavPanel";
import { getCurrentUser } from "../../utils/auth";
import { shellSpaces, spaceForPath, ShellSpace } from "../../config/shellNav";

const PANEL_KEY = "globalerp.shell.panelOpen";

/**
 * The left shell: a permanent dark icon rail plus one contextual panel that
 * swaps with the active "space" and collapses away for a full-width main
 * area (ClickUp / Linear shape). The active space always follows the route;
 * clicking a rail space opens its first view (and re-clicking the active one
 * collapses the panel).
 */
export default function LeftSidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const user = getCurrentUser();

  const spaces = useMemo(() => shellSpaces(user), [user]);
  const activeSpace = spaceForPath(spaces, location.pathname);

  const [panelOpen, setPanelOpen] = useState(() => {
    try {
      return localStorage.getItem(PANEL_KEY) !== "0";
    } catch {
      return true;
    }
  });

  useEffect(() => {
    try { localStorage.setItem(PANEL_KEY, panelOpen ? "1" : "0"); } catch { /* private mode */ }
  }, [panelOpen]);

  function pick(space: ShellSpace) {
    if (space.id === activeSpace.id) {
      setPanelOpen((v) => !v);
      return;
    }
    setPanelOpen(true);
    const first = space.sections.flatMap((s) => s.items)[0];
    if (first) navigate(first.path);
  }

  return (
    <div className="h-full flex shrink-0">
      <RailNav
        spaces={spaces}
        activeId={activeSpace.id}
        onPick={pick}
        panelOpen={panelOpen}
        onTogglePanel={() => setPanelOpen((v) => !v)}
      />
      <div className={`h-full overflow-hidden transition-[width] duration-200 ease-out ${panelOpen ? "w-[224px]" : "w-0"}`}>
        <NavPanel space={activeSpace} />
      </div>
    </div>
  );
}
