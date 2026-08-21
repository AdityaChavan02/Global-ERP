import { ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Users,
  UserPlus,
  Mail,
  Wallet,
  CalendarDays,
  Clock,
  FileText,
  MessageSquareWarning,
  Settings,
} from "lucide-react";
import {
  SidebarProvider,
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarInset,
} from "../ui/sidebar";
import { Badge } from "../ui/badge";
import NotificationBell from "./NotificationBell";
import ThemeToggle from "../../../theme/ThemeToggle";

type HrmsNavItem = {
  id: string;
  label: string;
  path: string;
  icon: typeof Users;
  available: boolean;
};

function getCurrentRole(): "HR" | "ADMIN" | "EMPLOYEE" {
  try {
    const raw = localStorage.getItem("user");
    if (!raw) return "EMPLOYEE";
    return JSON.parse(raw)?.role ?? "EMPLOYEE";
  } catch {
    return "EMPLOYEE";
  }
}

// HR/Admin panel (HRMS spec Section 5) — HR back-office tools.
const HR_NAV_ITEMS: HrmsNavItem[] = [
  { id: "employees", label: "Employee Master", path: "/hrms/employees", icon: Users, available: true },
  { id: "onboarding", label: "Onboarding", path: "/hrms/onboarding", icon: UserPlus, available: true },
  { id: "offer-letters", label: "Offer Letters", path: "/hrms/offer-letters", icon: Mail, available: true },
  { id: "payroll", label: "Salary & Payroll", path: "/hrms/payroll", icon: Wallet, available: true },
  { id: "leave", label: "Leave Management", path: "/hrms/leave", icon: CalendarDays, available: false },
  { id: "attendance", label: "Attendance", path: "/hrms/attendance", icon: Clock, available: false },
  { id: "documents", label: "Document Center", path: "/hrms/documents", icon: FileText, available: false },
  { id: "grievance", label: "Issue Management", path: "/hrms/grievance", icon: MessageSquareWarning, available: false },
  { id: "policy", label: "Policy Configuration", path: "/hrms/policy", icon: Settings, available: false },
];

// Employee self-service panel (HRMS spec Section 6) — deliberately a
// different, smaller set of items: no Employee Master, no Onboarding
// pipeline, no HR-wide Offer Letters/Payroll tools. Every item here is
// scoped to "my own record" by the backend regardless of what's shown.
const EMPLOYEE_NAV_ITEMS: HrmsNavItem[] = [
  { id: "my-salary", label: "My Salary Structure", path: "/hrms/my-salary", icon: Wallet, available: true },
  { id: "leave", label: "My Leave", path: "/hrms/leave", icon: CalendarDays, available: false },
  { id: "attendance", label: "Punch In/Out", path: "/hrms/attendance", icon: Clock, available: false },
  { id: "documents", label: "My Documents", path: "/hrms/documents", icon: FileText, available: false },
  { id: "grievance", label: "Raise an Issue", path: "/hrms/grievance", icon: MessageSquareWarning, available: false },
];

export default function HrmsShell({ title, children }: { title: string; children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const role = getCurrentRole();
  const isHrOrAdmin = role === "HR" || role === "ADMIN";
  const navItems = isHrOrAdmin ? HR_NAV_ITEMS : EMPLOYEE_NAV_ITEMS;

  return (
    <div className="min-h-screen bg-background">
      <div className="shadow-sm bg-primary">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <Link to="/chat" className="flex items-center gap-2 text-primary-foreground hover:opacity-80 transition-opacity">
            <ArrowLeft size={20} />
            <span>Back to Dashboard</span>
          </Link>
          <div className="text-primary-foreground font-semibold">HR System{isHrOrAdmin ? " — HR" : ""}</div>
          <div className="flex items-center gap-3">
            <NotificationBell />
            <ThemeToggle />
          </div>
        </div>
      </div>

      <SidebarProvider defaultOpen>
        <div className="max-w-[1600px] mx-auto w-full flex">
          <Sidebar collapsible="none" className="border-r border-sidebar-border bg-sidebar min-h-[calc(100vh-64px)]">
            <SidebarContent>
              <SidebarGroup>
                <SidebarGroupLabel className="text-muted-foreground">
                  {isHrOrAdmin ? "HR Admin Panel" : "My HR"}
                </SidebarGroupLabel>
                <SidebarGroupContent>
                  <SidebarMenu>
                    {navItems.map((item) => {
                      const Icon = item.icon;
                      const isActive = location.pathname === item.path;
                      return (
                        <SidebarMenuItem key={item.id}>
                          <SidebarMenuButton
                            data-active={isActive}
                            disabled={!item.available}
                            onClick={() => item.available && navigate(item.path)}
                            className={
                              isActive
                                ? "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground data-[active=true]:bg-primary data-[active=true]:text-primary-foreground"
                                : !item.available
                                ? "opacity-50 cursor-not-allowed"
                                : "text-sidebar-foreground hover:bg-sidebar-accent"
                            }
                          >
                            <Icon size={16} />
                            <span>{item.label}</span>
                          </SidebarMenuButton>
                          {!item.available && (
                            <Badge variant="secondary" className="ml-auto mr-2 text-[10px]">
                              Soon
                            </Badge>
                          )}
                        </SidebarMenuItem>
                      );
                    })}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            </SidebarContent>
          </Sidebar>

          <SidebarInset className="bg-background">
            <div className="px-4 sm:px-6 lg:px-8 py-8">
              <h1 className="text-2xl font-semibold text-foreground mb-6">{title}</h1>
              {children}
            </div>
          </SidebarInset>
        </div>
      </SidebarProvider>
    </div>
  );
}
