import {
  LayoutDashboard,
  MessageSquare,
  Hash,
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
  FolderKanban,
  Landmark,
  Ruler,
  Wrench,
  Zap,
  Droplets,
  Truck,
  ShieldCheck,
  Laptop,
  DollarSign,
  BarChart3,
  FileSpreadsheet,
  ListTodo,
  Inbox as InboxIcon,
  History,
  Fingerprint,
  Layers,
  Store,
  type LucideIcon,
} from "lucide-react";
import { CurrentUser, canReadEmployeeMaster, isHr } from "../utils/auth";
import { departmentLabel } from "./departments";

export interface NavItem {
  id: string;
  label: string;
  path: string;
  icon: LucideIcon;
  visible: (user: CurrentUser | null) => boolean;
  /** Nested sub-items, shown indented under this item in the nav panel and
   *  expanded when the item or one of its children owns the route. */
  children?: NavItem[];
}

export interface NavGroup {
  id: string;
  label: string;
  items: NavItem[];
}

const always = () => true;

// Top-level items: the employee's own work, shown flat and first.
export const OVERVIEW_ITEMS: NavItem[] = [
  { id: "dashboard", label: "Dashboard", path: "/dashboard", icon: LayoutDashboard, visible: always },
  { id: "ceo-overview", label: "CEO Overview", path: "/ceo-overview", icon: Landmark, visible: (u) => !!u?.is_ceo },
  { id: "inbox", label: "Inbox", path: "/inbox", icon: InboxIcon, visible: always },
  { id: "audit", label: "Audit Log", path: "/audit", icon: History, visible: always },
  { id: "ai-chat", label: "AI Chat", path: "/chat", icon: MessageSquare, visible: always },
  { id: "tasks", label: "Tasks", path: "/tasks", icon: ListTodo, visible: always },
  { id: "channels", label: "Channels", path: "/channels", icon: Hash, visible: always },
];

// One department dashboard shows, matching the user's own department.
export const DEPARTMENT_ITEMS: NavItem[] = [
  { id: "admin-dashboard", label: "Admin Dashboard", path: "/admin-dashboard", icon: Building2, visible: (u) => departmentLabel(u?.department_id) === "Admin" },
  { id: "export-dashboard", label: "Export Dashboard", path: "/export-dashboard", icon: Ship, visible: (u) => departmentLabel(u?.department_id) === "Export" },
  { id: "procurement-dashboard", label: "Procurement Dashboard", path: "/procurement-dashboard", icon: ClipboardList, visible: (u) => departmentLabel(u?.department_id) === "Procurement" },
  {
    id: "pmg-dashboard", label: "PMG Portal", path: "/pmg-dashboard", icon: HardHat,
    visible: (u) => departmentLabel(u?.department_id) === "PMG",
    children: [
      { id: "pmg-master-deliverables", label: "Master Deliverables", path: "/pmg/master-deliverables", icon: Layers, visible: (u) => departmentLabel(u?.department_id) === "PMG" },
      { id: "pmg-vendor-master", label: "Vendor Master Data", path: "/pmg/vendor-master-data", icon: Store, visible: (u) => departmentLabel(u?.department_id) === "PMG" },
    ],
  },
  { id: "pmg-projects", label: "Projects", path: "/pmg-projects", icon: FolderKanban, visible: (u) => departmentLabel(u?.department_id) === "PMG" },
  { id: "structural-dashboard", label: "Structural Dashboard", path: "/structural-dashboard", icon: Ruler, visible: (u) => departmentLabel(u?.department_id) === "Structural" },
  { id: "architecture-dashboard", label: "Architecture Dashboard", path: "/architecture-dashboard", icon: Building2, visible: (u) => departmentLabel(u?.department_id) === "Architecture" },
  { id: "mechanical-dashboard", label: "Mechanical Dashboard", path: "/mechanical-dashboard", icon: Wrench, visible: (u) => departmentLabel(u?.department_id) === "Mechanical" },
  { id: "electrical-dashboard", label: "Electrical Dashboard", path: "/electrical-dashboard", icon: Zap, visible: (u) => departmentLabel(u?.department_id) === "Electrical" },
  { id: "plumbing-dashboard", label: "Plumbing Dashboard", path: "/plumbing-dashboard", icon: Droplets, visible: (u) => departmentLabel(u?.department_id) === "Plumbing" },
  { id: "delivery-head-dashboard", label: "Delivery Head Dashboard", path: "/delivery-head-dashboard", icon: Truck, visible: (u) => u?.department_id === "dept-delivery" },
];

// Design Department: a "Projects" entry for the 5 drawing-register
// sub-departments. Opens the project list -> a project's Drawing Register.
const DESIGN_DEPT_LABELS = ["Architecture", "Structural", "Mechanical", "Electrical", "Plumbing"];
export const DESIGN_ITEMS: NavItem[] = [
  {
    id: "design-projects",
    label: "Projects",
    path: "/design/projects",
    icon: Ruler,
    visible: (u) => DESIGN_DEPT_LABELS.includes(departmentLabel(u?.department_id)),
  },
];

export const FINANCE_ITEMS: NavItem[] = [
  { id: "finance-travel-analytics", label: "Finance Dashboard", path: "/finance/travel-analytics", icon: BarChart3, visible: (u) => departmentLabel(u?.department_id) === "Finance" },
  { id: "finance-travel-claims", label: "Travel Claims", path: "/finance/travel-claims", icon: FileSpreadsheet, visible: (u) => departmentLabel(u?.department_id) === "Finance" },
  { id: "finance-billing", label: "Project Billing", path: "/finance/billing", icon: DollarSign, visible: (u) => departmentLabel(u?.department_id) === "Finance" },
  { id: "finance-collections", label: "Project Collections", path: "/finance/collections", icon: Landmark, visible: (u) => departmentLabel(u?.department_id) === "Finance" },
];

// HR manages HRMS tools. Employee Master is the one shared read-only view
// available to the Admin department as well.
export const HR_MANAGEMENT_GROUPS: NavGroup[] = [
  {
    id: "hr-dashboard-group",
    label: "",
    items: [
      { id: "hr-dashboard", label: "HR Dashboard", path: "/hrms/dashboard", icon: BarChart3, visible: isHr },
      { id: "hr-employees", label: "Employee Master", path: "/hrms/employees", icon: Users, visible: canReadEmployeeMaster },
    ]
  },
  {
    id: "hr-recruitment-group",
    label: "Recruitment",
    items: [
      { id: "hr-recruitment", label: "Interview Tracker", path: "/hrms/recruitment", icon: ClipboardList, visible: isHr },
      { id: "hr-recruitment-applications", label: "Interview Applications", path: "/hrms/recruitment/applications", icon: FileText, visible: isHr },
      { id: "hr-recruitment-feedback", label: "Interview Feedback", path: "/hrms/recruitment/feedback", icon: MessageSquare, visible: isHr },
    ]
  },
  {
    id: "hr-onboarding-group",
    label: "Onboarding",
    items: [
      { id: "hr-onboarding", label: "Onboarding", path: "/hrms/onboarding", icon: UserPlus, visible: isHr },
      { id: "hr-agreements", label: "Agreements", path: "/hrms/agreements", icon: FileText, visible: (u) => isHr(u) || !!u?.is_ceo },
      { id: "hr-offer-letters", label: "Offer Letters", path: "/hrms/offer-letters", icon: Mail, visible: isHr },
      // F8: IT Asset Issuance is a step at the end of onboarding, once the
      // joining date is confirmed - not a freestanding Employment tool.
      { id: "hr-it-asset", label: "IT Asset Issuance", path: "/hrms/it-assets", icon: Laptop, visible: isHr },
    ]
  },
  {
    id: "hr-employment-group",
    label: "Employment",
    items: [
      { id: "hr-payroll", label: "Salary & Payroll", path: "/hrms/payroll", icon: Wallet, visible: isHr },
      { id: "hr-reimbursement", label: "Reimbursements", path: "/hrms/reimbursement", icon: DollarSign, visible: isHr },
      { id: "hr-leave", label: "Leave Management", path: "/hrms/leave", icon: CalendarDays, visible: isHr },
      { id: "hr-attendance", label: "Attendance", path: "/hrms/attendance/compliance", icon: Clock, visible: isHr },
      { id: "hr-biometric", label: "Biometric Devices", path: "/hrms/attendance/biometric", icon: Fingerprint, visible: isHr },
      { id: "hr-documents", label: "Document Center", path: "/hrms/documents", icon: FileText, visible: isHr },
      { id: "hr-grievance", label: "Issue Management", path: "/hrms/grievance", icon: MessageSquareWarning, visible: isHr },
      { id: "hr-company-policies", label: "Company Policies", path: "/hrms/company-policies", icon: ShieldCheck, visible: isHr },
      { id: "hr-policy", label: "Policy Configuration", path: "/hrms/policy", icon: Settings, visible: isHr },
    ]
  },
  {
    id: "hr-exit-group",
    label: "Separation",
    items: [
      { id: "hr-exit-overview", label: "Exit Overview", path: "/hrms/exit", icon: LayoutDashboard, visible: isHr },
      { id: "hr-exit-checklist", label: "Exit Checklist", path: "/hrms/exit/checklist", icon: ClipboardList, visible: isHr },
      { id: "hr-exit-interview", label: "Exit Interview", path: "/hrms/exit/interview", icon: MessageSquare, visible: isHr },
      { id: "hr-exit-handover", label: "Handover", path: "/hrms/exit/handover", icon: FileText, visible: isHr },
      { id: "hr-exit-nodues", label: "No Dues Clearance", path: "/hrms/exit/no-dues", icon: ShieldCheck, visible: isHr },
      { id: "hr-exit-settlement", label: "Full & Final Settlement", path: "/hrms/exit/settlement", icon: DollarSign, visible: isHr },
    ]
  }
];

// Personal self-service items: every employee's own HR record, in its own
// sidebar section. HR users see this too, separate from the
// organisation-level tools above, even though a couple of pages reuse the
// same URL and show a "My X" tab alongside the org-wide one.
export const MY_HR_ITEMS: NavItem[] = [
  { id: "my-dashboard", label: "My Dashboard", path: "/hrms/my-dashboard", icon: LayoutDashboard, visible: always },
  { id: "my-salary", label: "My Salary Structure", path: "/hrms/my-salary", icon: Wallet, visible: always },
  { id: "my-payslips", label: "My Payslips", path: "/hrms/my-payslips", icon: FileText, visible: always },
  { id: "my-leave", label: "My Leave", path: "/hrms/leave", icon: CalendarDays, visible: always },
  { id: "my-reimbursement", label: "Reimbursements", path: "/hrms/reimbursement", icon: DollarSign, visible: always },
  { id: "my-attendance", label: "Punch In/Out", path: "/hrms/attendance", icon: Clock, visible: always },
  { id: "my-documents", label: "My Documents", path: "/hrms/documents", icon: FileText, visible: always },
  { id: "my-it-assets", label: "My IT Assets", path: "/hrms/it-assets", icon: Laptop, visible: always },
  { id: "my-grievance", label: "Raise an Issue", path: "/hrms/grievance", icon: MessageSquareWarning, visible: always },
  { id: "company-policies", label: "Company Policies", path: "/hrms/company-policies", icon: ShieldCheck, visible: always },
];

export function visibleItems(items: NavItem[], user: CurrentUser | null): NavItem[] {
  return items
    .filter((item) => item.visible(user))
    .map((item) =>
      item.children
        ? { ...item, children: item.children.filter((c) => c.visible(user)) }
        : item,
    );
}

/** Every path an item covers - its own plus its children's. */
export function navItemPaths(item: NavItem): string[] {
  return [item.path, ...(item.children ?? []).map((c) => c.path)];
}
