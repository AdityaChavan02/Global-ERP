import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router";
import TopNavbar from "./TopNavbar";
import LeftSidebar from "./LeftSidebar";
import CopilotPanel from "./CopilotPanel";
import NotificationToaster from "./NotificationToaster";
import IdleTimeoutProvider from "./IdleTimeoutProvider";
import { RightPanelProvider } from "./RightPanelProvider";
import { useRightPanelReservation } from "./rightPanel";

const PANEL_KEY = "globalerp.shell.panelOpen";

export default function AppShell() {
  return (
    <RightPanelProvider>
      <AppShellInner />
    </RightPanelProvider>
  );
}

function AppShellInner() {
  const [copilotOpen, setCopilotOpen] = useState(false);
  const location = useLocation();
  const rightPanel = useRightPanelReservation();

  const [panelOpen, setPanelOpen] = useState(() => {
    try { return localStorage.getItem(PANEL_KEY) !== "0"; } catch { return true; }
  });
  useEffect(() => {
    try { localStorage.setItem(PANEL_KEY, panelOpen ? "1" : "0"); } catch { /* private mode */ }
  }, [panelOpen]);

  // Settings is a focus view - collapse the nav panel when navigating into
  // it so the wide two-column settings layout has room. Re-opening is a
  // manual toggle. This is a route-transition side effect, not state sync.
  const onSettings = location.pathname.startsWith("/settings");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (onSettings) setPanelOpen(false);
  }, [onSettings]);

  // A right-side drawer reserves its width here; give it that much room plus
  // the 2px frame gutter so the route container reflows beside it instead of
  // being covered - the same push the Copilot panel does. Overlay (0) when
  // the Copilot panel is open so the two never fight for the same edge.
  const reserved = rightPanel && rightPanel.reservedWidth > 0 && !copilotOpen
    ? rightPanel.reservedWidth + 2
    : 0;

  return (
    <div className="h-screen w-full flex flex-col overflow-hidden bg-background">
      {/* Full-width top bar, above everything. */}
      <TopNavbar copilotOpen={copilotOpen} onToggleCopilot={() => setCopilotOpen((v) => !v)} />

      {/* Below the navbar: a 2px inset frame. Every surface - the rail, the
          nav panel, the main container, the Copilot panel - is its own
          rounded card, separated by a 2px gutter, all the same height, all
          clearing the viewport edges by 2px. */}
      <div className="app-canvas flex-1 min-h-0 flex overflow-hidden bg-background p-[2px]">
        <LeftSidebar
          panelOpen={panelOpen}
          onTogglePanel={() => setPanelOpen((v) => !v)}
          onOpenPanel={() => setPanelOpen(true)}
        />

        <main
          className="flex-1 min-w-0 min-h-0 flex overflow-hidden transition-[padding] duration-200 ease-out"
          style={{ paddingRight: reserved }}
        >
          <div
            key={location.pathname}
            className="route-enter h-full min-w-0 w-full overflow-y-auto overflow-x-hidden bg-card border border-border rounded-md"
          >
            <Outlet />
          </div>
        </main>
        <CopilotPanel open={copilotOpen} onClose={() => setCopilotOpen(false)} />
      </div>

      <NotificationToaster />
      <IdleTimeoutProvider />
    </div>
  );
}
