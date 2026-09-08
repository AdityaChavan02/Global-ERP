import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router";
import TopNavbar from "./TopNavbar";
import LeftSidebar from "./LeftSidebar";
import CopilotPanel from "./CopilotPanel";
import NotificationToaster from "./NotificationToaster";
import IdleTimeoutProvider from "./IdleTimeoutProvider";

const PANEL_KEY = "globalerp.shell.panelOpen";

export default function AppShell() {
  const [copilotOpen, setCopilotOpen] = useState(false);
  const location = useLocation();

  const [panelOpen, setPanelOpen] = useState(() => {
    try { return localStorage.getItem(PANEL_KEY) !== "0"; } catch { return true; }
  });
  useEffect(() => {
    try { localStorage.setItem(PANEL_KEY, panelOpen ? "1" : "0"); } catch { /* private mode */ }
  }, [panelOpen]);

  return (
    <div className="h-screen w-full flex flex-col overflow-hidden bg-background">
      {/* Full-width top bar, above everything. */}
      <TopNavbar copilotOpen={copilotOpen} onToggleCopilot={() => setCopilotOpen((v) => !v)} />

      {/* Below the navbar: a 3px inset frame. The rail is its own rounded
          chip with a 3px gap; the nav panel and the main container then butt
          together so their rounded outer corners line up top and bottom as
          one shape, split by a single divider. All three are the same
          height and clear the viewport bottom by 3px. */}
      <div className="flex-1 min-h-0 flex overflow-hidden bg-background p-[3px]">
        <LeftSidebar
          panelOpen={panelOpen}
          onTogglePanel={() => setPanelOpen((v) => !v)}
          onOpenPanel={() => setPanelOpen(true)}
        />

        <main className="flex-1 min-w-0 min-h-0 flex overflow-hidden">
          <div
            key={location.pathname}
            className={`route-enter h-full min-w-0 w-full overflow-y-auto overflow-x-hidden bg-card border border-border rounded-r-md ${
              panelOpen ? "" : "rounded-l-md"
            }`}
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
