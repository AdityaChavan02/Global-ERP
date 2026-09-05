import { useState } from "react";
import { Outlet, useLocation } from "react-router";
import { SidebarProvider } from "../ui/sidebar";
import TopNavbar from "./TopNavbar";
import LeftSidebar from "./LeftSidebar";
import CopilotPanel from "./CopilotPanel";
import NotificationToaster from "./NotificationToaster";
import IdleTimeoutProvider from "./IdleTimeoutProvider";

export default function AppShell() {
  const [copilotOpen, setCopilotOpen] = useState(false);
  const location = useLocation();

  return (
    <SidebarProvider defaultOpen className="h-screen w-full overflow-hidden bg-background">
      <div className="h-full w-full flex overflow-hidden">
        <LeftSidebar />
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
          <TopNavbar copilotOpen={copilotOpen} onToggleCopilot={() => setCopilotOpen((v) => !v)} />
          <div className="flex-1 min-h-0 flex overflow-hidden bg-background">
            <main
              style={{ boxShadow: "var(--shadow-inset)" }}
              className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden bg-background"
            >
              <div key={location.pathname} className="route-enter h-full min-w-0 w-full">
                <Outlet />
              </div>
            </main>
            <CopilotPanel open={copilotOpen} onClose={() => setCopilotOpen(false)} />
          </div>
        </div>
      </div>
      <NotificationToaster />
      <IdleTimeoutProvider />
    </SidebarProvider>
  );
}
