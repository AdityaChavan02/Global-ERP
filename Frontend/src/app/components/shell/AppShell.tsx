import { Suspense, useEffect, useState } from "react";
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
    ? `calc(${rightPanel.reservedWidth}px + var(--shell-gap, 2px))`
    : 0;

  return (
    <div className="h-screen w-full flex flex-col overflow-hidden bg-background">
      {/* Full-width top bar, above everything. */}
      <TopNavbar copilotOpen={copilotOpen} onToggleCopilot={() => setCopilotOpen((v) => !v)} />

      {/* Below the navbar: an inset frame. Every surface - the rail, the
          nav panel, the main container, the Copilot panel - is its own
          rounded card, separated by the --shell-gap gutter (2px normally,
          wider when a backdrop is on so the colour shows). */}
      <div className="app-canvas flex-1 min-h-0 flex overflow-hidden bg-background" style={{ padding: "var(--shell-gap, 2px)" }}>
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
            className="route-enter h-full min-w-0 flex-1 overflow-y-auto overflow-x-hidden scroll-thin bg-card border border-border rounded-md"
          >
            <Suspense
              fallback={
                <div className="h-full flex items-center justify-center">
                  <div className="h-5 w-5 rounded-full border-2 border-border border-t-primary animate-spin" />
                </div>
              }
            >
              <Outlet />
            </Suspense>
          </div>
        </main>
        <CopilotPanel open={copilotOpen} onClose={() => setCopilotOpen(false)} />
      </div>

      <NotificationToaster />
      <IdleTimeoutProvider />
    </div>
  );
}
