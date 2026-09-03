import { useState } from "react";
import { Outlet, useLocation } from "react-router";
import { SidebarProvider } from "../ui/sidebar";
import TopNavbar from "./TopNavbar";
import LeftSidebar from "./LeftSidebar";
import CopilotPanel from "./CopilotPanel";
import NotificationToaster from "./NotificationToaster";

export default function AppShell() {
  const [copilotOpen, setCopilotOpen] = useState(false);
  const location = useLocation();

  return (
    <SidebarProvider defaultOpen className="h-screen w-full overflow-hidden bg-background">
      <div className="h-full w-full flex overflow-hidden">
        <LeftSidebar />
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
          <TopNavbar copilotOpen={copilotOpen} onToggleCopilot={() => setCopilotOpen((v) => !v)} />
          <div className="flex-1 min-h-0 flex overflow-hidden">
            <main className="flex-1 min-w-0 flex flex-col overflow-y-auto overflow-x-hidden">
              <div key={location.pathname} className="route-enter flex-1 min-h-0 min-w-0 w-full flex flex-col">
                <Outlet />
              </div>
            </main>
            <CopilotPanel open={copilotOpen} onClose={() => setCopilotOpen(false)} />
          </div>
        </div>
      </div>
      <NotificationToaster />
    </SidebarProvider>
  );
}
