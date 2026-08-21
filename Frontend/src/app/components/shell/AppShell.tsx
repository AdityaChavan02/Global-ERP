import { useState } from "react";
import { Outlet } from "react-router";
import { SidebarProvider } from "../ui/sidebar";
import TopNavbar from "./TopNavbar";
import LeftSidebar from "./LeftSidebar";
import CopilotPanel from "./CopilotPanel";

export default function AppShell() {
  const [copilotOpen, setCopilotOpen] = useState(false);

  return (
    <SidebarProvider defaultOpen className="h-screen w-full overflow-hidden bg-background">
      <div className="h-full w-full flex overflow-hidden">
        <LeftSidebar />
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
          <TopNavbar copilotOpen={copilotOpen} onToggleCopilot={() => setCopilotOpen((v) => !v)} />
          <div className="flex-1 min-h-0 flex overflow-hidden">
            <main className="flex-1 min-w-0 overflow-y-auto">
              <Outlet />
            </main>
            <CopilotPanel open={copilotOpen} onClose={() => setCopilotOpen(false)} />
          </div>
        </div>
      </div>
    </SidebarProvider>
  );
}
