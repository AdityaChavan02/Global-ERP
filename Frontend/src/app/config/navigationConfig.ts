import {
  LayoutDashboard,
  MessageSquare,
  Users,
  UserPlus,
  Mail,
  Wallet,
  CalendarDays,
  Clock,
  FileText,
  MessageSquareWarning,
  Settings,
  Building2,
  Ship,
  ClipboardList,
  HardHat,
  Landmark,
  Ruler,
  Wrench,
  Zap,
  Droplets,
  Truck,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { CurrentUser, isHrOrAdmin } from "../utils/auth";
import { departmentLabel } from "./departments";

export interface NavItem {
  id: string;
  label: string;
  path: string;
  icon: LucideIcon;
  visible: (user: CurrentUser | null) => boolean;
}

const always = () => true;

// Top-level items: the employee's own work, shown flat and first.
export const OVERVIEW_ITEMS: NavItem[] = [
  { id: "dashboard", label: "Dashboard", path: "/dashboard", icon: LayoutDashboard, visible: always },
  { id: "ai-chat", label: "AI Chat", path: "/chat", icon: MessageSquare, visible: always },
];

// One department dashboard shows, matching the user's own department.
export const DEPARTMENT_ITEMS: NavItem[] = [
  { id: "admin-dashboard", label: "Admin Dashboard", path: "/admin-dashboard", icon: Building2, visible: (u) => departmentLabel(u?.department_id) === "Admin" },
  { id: "export-dashboard", label: "Export Dashboard", path: "/export-dashboard", icon: Ship, visible: (u) => departmentLabel(u?.department_id) === "Export" },
  { id: "procurement-dashboard", label: "Procurement Dashboard", path: "/procurement-dashboard", icon: ClipboardList, visible: (u) => departmentLabel(u?.department_id) === "Procurement" },
  { id: "pmg-dashboard", label: "PMG Dashboard", path: "/pmg-dashboard", icon: HardHat, visible: (u) => departmentLabel(u?.department_id) === "PMG" },
  { id: "structural-dashboard", label: "Structural Dashboard", path: "/structural-dashboard", icon: Ruler, visible: (u) => departmentLabel(u?.department_id) === "Structural" },
  { id: "finance-dashboard", label: "Finance Dashboard", path: "/finance-dashboard", icon: Landmark, visible: (u) => departmentLabel(u?.department_id) === "Finance" },
  { id: "architecture-dashboard", label: "Architecture Dashboard", path: "/architecture-dashboard", icon: Building2, visible: (u) => departmentLabel(u?.department_id) === "Architecture" },
  { id: "mechanical-dashboard", label: "Mechanical Dashboard", path: "/mechanical-dashboard", icon: Wrench, visible: (u) => departmentLabel(u?.department_id) === "Mechanical" },
  { id: "electrical-dashboard", label: "Electrical Dashboard", path: "/electrical-dashboard", icon: Zap, visible: (u) => departmentLabel(u?.department_id) === "Electrical" },
  { id: "plumbing-dashboard", label: "Plumbing Dashboard", path: "/plumbing-dashboard", icon: Droplets, visible: (u) => departmentLabel(u?.department_id) === "Plumbing" },
  { id: "delivery-head-dashboard", label: "Delivery Head Dashboard", path: "/delivery-head-dashboard", icon: Truck, visible: (u) => u?.department_id === "dept-delivery" },
];

// Organisation-level HR tools: visible to HR/Admin only, under their own
// sidebar section separate from their personal self-service items.
export const HR_MANAGEMENT_ITEMS: NavItem[] = [
  { id: "hr-employees", label: "Employee Master", path: "/admin-dashboard", icon: Users, visible: isHrOrAdmin },
  { id: "hr-onboarding", label: "Onboarding", path: "/hrms/onboarding", icon: UserPlus, visible: isHrOrAdmin },
  { id: "hr-offer-letters", label: "Offer Letters", path: "/hrms/offer-letters", icon: Mail, visible: isHrOrAdmin },
  { id: "hr-payroll", label: "Salary & Payroll", path: "/hrms/payroll", icon: Wallet, visible: isHrOrAdmin },
  { id: "hr-leave", label: "Leave Management", path: "/hrms/leave", icon: CalendarDays, visible: isHrOrAdmin },
  { id: "hr-attendance", label: "Attendance", path: "/hrms/attendance", icon: Clock, visible: isHrOrAdmin },
  { id: "hr-documents", label: "Document Center", path: "/hrms/documents", icon: FileText, visible: isHrOrAdmin },
  { id: "hr-grievance", label: "Issue Management", path: "/hrms/grievance", icon: MessageSquareWarning, visible: isHrOrAdmin },
  { id: "hr-policy", label: "Policy Configuration", path: "/hrms/policy", icon: Settings, visible: isHrOrAdmin },
];

// Personal self-service items: every employee's own HR record, in its own
// sidebar section. HR/Admin users see this too, separate from the
// organisation-level tools above, even though a couple of pages reuse the
// same URL and show a "My X" tab alongside the org-wide one.
export const MY_HR_ITEMS: NavItem[] = [
  { id: "my-salary", label: "My Salary Structure", path: "/hrms/my-salary", icon: Wallet, visible: always },
  { id: "my-payslips", label: "My Payslips", path: "/hrms/my-payslips", icon: FileText, visible: always },
  { id: "my-leave", label: "My Leave", path: "/hrms/leave", icon: CalendarDays, visible: always },
  { id: "my-attendance", label: "Punch In/Out", path: "/hrms/attendance", icon: Clock, visible: always },
  { id: "my-documents", label: "My Documents", path: "/hrms/documents", icon: FileText, visible: always },
  { id: "my-grievance", label: "Raise an Issue", path: "/hrms/grievance", icon: MessageSquareWarning, visible: always },
  { id: "company-policies", label: "Company Policies", path: "/hrms/company-policies", icon: ShieldCheck, visible: always },
];

export function visibleItems(items: NavItem[], user: CurrentUser | null): NavItem[] {
  return items.filter((item) => item.visible(user));
}
