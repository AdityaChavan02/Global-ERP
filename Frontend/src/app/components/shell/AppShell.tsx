import { useState } from "react";
import { Outlet, useLocation } from "react-router";
import TopNavbar from "./TopNavbar";
import LeftSidebar from "./LeftSidebar";
import CopilotPanel from "./CopilotPanel";
import NotificationToaster from "./NotificationToaster";
import IdleTimeoutProvider from "./IdleTimeoutProvider";

export default function AppShell() {
  const [copilotOpen, setCopilotOpen] = useState(false);
  const location = useLocation();

  return (
    <div className="h-screen w-full flex flex-col overflow-hidden bg-background">
      {/* Full-width top bar spans everything, including over the rail. */}
      <TopNavbar copilotOpen={copilotOpen} onToggleCopilot={() => setCopilotOpen((v) => !v)} />

      <div className="flex-1 min-h-0 flex overflow-hidden bg-background">
        {/* Rail + contextual panel, starting below the navbar. The rail
            carries a 2px margin (1px on the right) so it floats as a
            rounded chip the same height as the main container. */}
        <LeftSidebar />

        <main className="flex-1 min-w-0 overflow-hidden bg-background p-[2px] pl-[1px]">
          <div
            key={location.pathname}
            className="route-enter h-full min-w-0 w-full overflow-y-auto overflow-x-hidden bg-card border border-border rounded-lg"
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
