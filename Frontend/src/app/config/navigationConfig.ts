import {
  RiDashboardHorizontalFill,
  RiVipCrownFill,
  RiInboxFill,
  RiFileHistoryFill,
  RiRobot2Fill,
  RiTodoFill,
  RiChat3Fill,
  RiBuilding2Fill,
  RiShipFill,
  RiShoppingCartFill,
  RiHammerFill,
  RiStackFill,
  RiStore2Fill,
  RiBuilding4Fill,
  RiScales3Fill,
  RiCompasses2Fill,
  RiToolsFill,
  RiFlashlightFill,
  RiDropFill,
  RiTruckFill,
  RiPencilRulerFill,
  RiBarChartBoxFill,
  RiFlightTakeoffFill,
  RiBillFill,
  RiHandCoinFill,
  RiLineChartFill,
  RiTeamFill,
  RiUserSearchFill,
  RiMoneyDollarCircleFill,
  RiUserAddFill,
  RiMacbookFill,
  RiMoneyRupeeCircleFill,
  RiRefund2Fill,
  RiRefundFill,
  RiCalendarCloseFill,
  RiCalendarCheckFill,
  RiFingerprintFill,
  RiFileList3Fill,
  RiErrorWarningFill,
  RiBookletFill,
  RiFileSettingsFill,
  RiLogoutBoxFill,
  RiSurveyFill,
  RiChatVoiceFill,
  RiFileTransferFill,
  RiShieldCheckFill,
  RiSafe2Fill,
  RiDashboard3Fill,
  RiMoneyDollarBoxFill,
  RiCalendar2Fill,
  RiTimeFill,
  RiFolderUserFill,
  RiComputerFill,
  RiFeedbackFill,
  RiBook2Fill,
  RiUserFollowFill,
  RiBriefcase4Fill,
  RiLogoutCircleRFill,
  RiInboxArchiveFill,
  RiFileUserFill,
  RiShieldKeyholeFill,
  RiStarFill,
  RiSettings4Fill,
  type RemixiconComponentType,
} from "@remixicon/react";
import { CurrentUser, canReadEmployeeMaster, canManageCompanySettings, isHr, isManagerOrAbove, isSenior, hasArea } from "../utils/auth";
import { departmentLabel } from "./departments";

/** A nav glyph. Solid (filled) icons from Remix Icon - one distinct glyph
 *  per item, no repeats within a panel. */
export type NavIcon = RemixiconComponentType;

export interface NavItem {
  id: string;
  label: string;
  path: string;
  icon: NavIcon;
  visible: (user: CurrentUser | null) => boolean;
  /** Nested sub-items, shown indented under this item in the nav panel and
   *  expanded when the item or one of its children owns the route. */
  children?: NavItem[];
}

export interface NavGroup {
  id: string;
  label: string;
  /** Optional glyph shown left of the group header. */
  icon?: NavIcon;
  items: NavItem[];
}

const always = () => true;

// Top-level items: the employee's own work, shown flat and first.
export const OVERVIEW_ITEMS: NavItem[] = [
  { id: "dashboard", label: "Dashboard", path: "/dashboard", icon: RiDashboardHorizontalFill, visible: always },
  { id: "ceo-overview", label: "CEO Overview", path: "/ceo-overview", icon: RiVipCrownFill, visible: (u) => !!u?.is_ceo },
  { id: "system-admin", label: "System Admin", path: "/system-admin", icon: RiShieldKeyholeFill, visible: (u) => u?.role === "SYSTEM_ADMIN" },
  { id: "inbox", label: "Inbox", path: "/inbox", icon: RiInboxFill, visible: always },
  { id: "audit", label: "Audit Log", path: "/audit", icon: RiFileHistoryFill, visible: always },
  { id: "ai-chat", label: "AI Chat", path: "/chat", icon: RiRobot2Fill, visible: always },
  { id: "tasks", label: "Tasks", path: "/tasks", icon: RiTodoFill, visible: always },
  { id: "channels", label: "Channels", path: "/channels", icon: RiChat3Fill, visible: always },
];

// One department dashboard shows, matching the user's own department.
export const DEPARTMENT_ITEMS: NavItem[] = [
  { id: "admin-dashboard", label: "Admin Dashboard", path: "/admin-dashboard", icon: RiBuilding2Fill, visible: (u) => departmentLabel(u?.department_id) === "Admin" },
  { id: "export-dashboard", label: "Export Dashboard", path: "/export-dashboard", icon: RiShipFill, visible: (u) => departmentLabel(u?.department_id) === "Export" },
  { id: "procurement-dashboard", label: "Procurement Dashboard", path: "/procurement-dashboard", icon: RiShoppingCartFill, visible: (u) => departmentLabel(u?.department_id) === "Procurement" },
  {
    id: "pmg-dashboard", label: "PMG Portal", path: "/pmg-dashboard", icon: RiHammerFill,
    visible: (u) => departmentLabel(u?.department_id) === "PMG",
    children: [
      { id: "pmg-master-deliverables", label: "Master Deliverables", path: "/pmg/master-deliverables", icon: RiStackFill, visible: (u) => departmentLabel(u?.department_id) === "PMG" },
      { id: "pmg-vendor-master", label: "Vendor Master Data", path: "/pmg/vendor-master-data", icon: RiStore2Fill, visible: (u) => departmentLabel(u?.department_id) === "PMG" },
    ],
  },
  { id: "pmg-projects", label: "Projects", path: "/pmg-projects", icon: RiBuilding4Fill, visible: (u) => departmentLabel(u?.department_id) === "PMG" },
  { id: "mechanical-dashboard", label: "Mechanical Dashboard", path: "/mechanical-dashboard", icon: RiToolsFill, visible: (u) => departmentLabel(u?.department_id) === "Mechanical" },
  { id: "delivery-head-dashboard", label: "Delivery Head Dashboard", path: "/delivery-head-dashboard", icon: RiTruckFill, visible: (u) => u?.department_id === "dept-delivery" },
];

export const FINANCE_ITEMS: NavItem[] = [
  { id: "finance-travel-analytics", label: "Finance Dashboard", path: "/finance/travel-analytics", icon: RiBarChartBoxFill, visible: (u) => departmentLabel(u?.department_id) === "Finance" },
  { id: "finance-travel-claims", label: "Travel Claims", path: "/finance/travel-claims", icon: RiFlightTakeoffFill, visible: (u) => departmentLabel(u?.department_id) === "Finance" },
  { id: "finance-billing", label: "Project Billing", path: "/finance/billing", icon: RiBillFill, visible: (u) => departmentLabel(u?.department_id) === "Finance" },
  { id: "finance-collections", label: "Project Collections", path: "/finance/collections", icon: RiHandCoinFill, visible: (u) => departmentLabel(u?.department_id) === "Finance" },
];

// HR manages HRMS tools. Employee Master is the one shared read-only view
// available to the Admin department as well.
export const HR_MANAGEMENT_GROUPS: NavGroup[] = [
  // The everyday screens sit at the top, flat. Everything else is a collapsed group whose items
  // are indented under its heading, so the list is short until you open what you need.
  {
    id: "hr-main-group",
    label: "",
    items: [
      { id: "hr-dashboard", label: "HR Dashboard", path: "/hrms/dashboard", icon: RiLineChartFill, visible: (u) => hasArea(u, "dashboard") },
      { id: "hr-insights", label: "Management Insights", path: "/hrms/insights", icon: RiBarChartBoxFill, visible: (u) => u?.tier === "SENIOR" || isSenior(u) },
      { id: "hr-employees", label: "Employee Master", path: "/hrms/employees", icon: RiTeamFill, visible: (u) => canReadEmployeeMaster(u) || hasArea(u, "employees") },
      { id: "hr-attendance", label: "Attendance", path: "/hrms/attendance/compliance", icon: RiCalendarCheckFill, visible: (u) => isManagerOrAbove(u) || hasArea(u, "attendance") },
      { id: "hr-team-reviews", label: "Team Reviews", path: "/hrms/team-reviews", icon: RiStarFill, visible: (u) => u?.role === "TEAM_LEADER" || isHr(u) },
    ]
  },
  {
    id: "hr-hiring-group",
    label: "Hiring",
    icon: RiUserSearchFill,
    items: [
      { id: "hr-salary-decisions", label: "Salary Decisions", path: "/hrms/salary-decisions", icon: RiMoneyDollarCircleFill, visible: (u) => isHr(u) || isSenior(u) || u?.employee_id === "EMP006" },
      { id: "hr-reports", label: "HR Reports", path: "/hrms/reports", icon: RiBarChartBoxFill, visible: (u) => isHr(u) || isSenior(u) || u?.employee_id === "EMP006" },
      { id: "hr-training", label: "Training", path: "/hrms/training", icon: RiStarFill, visible: isHr },
      { id: "hr-induction", label: "Induction", path: "/hrms/induction", icon: RiTeamFill, visible: (u) => isHr(u) || isManagerOrAbove(u) },
      { id: "hr-records", label: "Uniform, Shoes, ID Cards", path: "/hrms/employee-records", icon: RiShieldCheckFill, visible: (u) => isHr(u) || isManagerOrAbove(u) },
      { id: "hr-manpower", label: "Manpower Requisition", path: "/hrms/manpower", icon: RiUserSearchFill, visible: (u) => isHr(u) || isManagerOrAbove(u) || isSenior(u) },
      { id: "hr-recruitment", label: "Recruitment Tracker", path: "/hrms/recruitment", icon: RiUserSearchFill, visible: (u) => hasArea(u, "recruitment") },
      { id: "hr-recruitment-logs", label: "Forms & Logs", path: "/hrms/recruitment-logs", icon: RiInboxArchiveFill, visible: (u) => hasArea(u, "recruitment") },
      { id: "hr-onboarding", label: "Onboarding", path: "/hrms/onboarding", icon: RiUserAddFill, visible: (u) => hasArea(u, "onboarding") },
    ]
  },
  {
    id: "hr-pay-group",
    label: "Pay & Leave",
    icon: RiMoneyRupeeCircleFill,
    items: [
      { id: "hr-payroll", label: "Salary & Payroll", path: "/hrms/payroll", icon: RiMoneyRupeeCircleFill, visible: (u) => hasArea(u, "payroll") },
      { id: "hr-advances", label: "Advance Deduction", path: "/hrms/advances", icon: RiMoneyRupeeCircleFill, visible: (u) => hasArea(u, "payroll") },
      { id: "hr-reimbursement", label: "Reimbursements", path: "/hrms/reimbursement", icon: RiRefund2Fill, visible: (u) => hasArea(u, "payroll") },
      { id: "hr-leave", label: "Leave Management", path: "/hrms/leave", icon: RiCalendarCloseFill, visible: (u) => hasArea(u, "leave") },
    ]
  },
  {
    id: "hr-services-group",
    label: "People Services",
    icon: RiFileList3Fill,
    items: [
      { id: "hr-documents", label: "Document Center", path: "/hrms/documents", icon: RiFileList3Fill, visible: (u) => hasArea(u, "documents") },
      { id: "hr-grievance", label: "Issue Management", path: "/hrms/grievance", icon: RiErrorWarningFill, visible: (u) => hasArea(u, "grievance") },
      { id: "hr-company-policies", label: "Company Policies", path: "/hrms/company-policies", icon: RiBookletFill, visible: (u) => hasArea(u, "policies") },
    ]
  },
  {
    id: "hr-exit-group",
    label: "Separation",
    icon: RiLogoutCircleRFill,
    items: [
      { id: "hr-exit-overview", label: "Exit Overview", path: "/hrms/exit", icon: RiLogoutBoxFill, visible: (u) => hasArea(u, "separation") },
      { id: "hr-exit-checklist", label: "Exit Checklist", path: "/hrms/exit/checklist", icon: RiSurveyFill, visible: (u) => hasArea(u, "separation") },
      { id: "hr-exit-interview", label: "Exit Interview", path: "/hrms/exit/interview", icon: RiChatVoiceFill, visible: (u) => hasArea(u, "separation") },
      { id: "hr-exit-handover", label: "Handover", path: "/hrms/exit/handover", icon: RiFileTransferFill, visible: (u) => hasArea(u, "separation") },
      { id: "hr-exit-nodues", label: "No Dues Clearance", path: "/hrms/exit/no-dues", icon: RiShieldCheckFill, visible: isHr },
      { id: "hr-exit-settlement", label: "Full & Final Settlement", path: "/hrms/exit/settlement", icon: RiSafe2Fill, visible: isHr },
    ]
  },
  {
    id: "hr-setup-group",
    label: "Setup",
    icon: RiSettings4Fill,
    items: [
      { id: "hr-policy", label: "Policy Configuration", path: "/hrms/policy", icon: RiFileSettingsFill, visible: (u) => hasArea(u, "policies") },
      { id: "hr-contractors", label: "Contractors", path: "/hrms/contractors", icon: RiTeamFill, visible: (u) => hasArea(u, "contractors") },
      { id: "hr-access", label: "Access & Roles", path: "/hrms/access", icon: RiShieldKeyholeFill, visible: isHr },
      { id: "hr-company-settings", label: "Company Settings", path: "/hrms/company-settings", icon: RiSettings4Fill, visible: canManageCompanySettings },
    ]
  }
];

// Personal self-service items: every employee's own HR record, in its own
// sidebar section. HR users see this too, separate from the
// organisation-level tools above, even though a couple of pages reuse the
// same URL and show a "My X" tab alongside the org-wide one.
export const MY_HR_ITEMS: NavItem[] = [
  // Every path is under /hrms/my-* so the "My HR" rail space owns it and the
  // employee stays in this portal - the components render their own
  // employee-side view (see the dual HR components' `hrOrAdmin` check, which
  // also excludes /hrms/my-*).
  { id: "my-dashboard", label: "Dashboard", path: "/hrms/my-dashboard", icon: RiDashboard3Fill, visible: always },
  { id: "my-salary-payslips", label: "Salary and Payslips", path: "/hrms/salary-payslips", icon: RiMoneyDollarBoxFill, visible: always },
  { id: "my-leave", label: "Leave", path: "/hrms/my-leave", icon: RiCalendar2Fill, visible: always },
  { id: "my-reimbursement", label: "Reimbursements", path: "/hrms/my-reimbursement", icon: RiRefundFill, visible: always },
  { id: "my-attendance", label: "Attendance", path: "/hrms/my-attendance", icon: RiTimeFill, visible: always },
  { id: "my-late-stay", label: "Late-Stay Grace", path: "/hrms/late-stay", icon: RiTimeFill, visible: always },
  { id: "my-trainings", label: "My Trainings", path: "/hrms/my-trainings", icon: RiStarFill, visible: always },
  { id: "my-performance", label: "Performance Review", path: "/hrms/performance", icon: RiStarFill, visible: always },
  { id: "my-induction", label: "My Induction", path: "/hrms/induction", icon: RiTeamFill, visible: always },
  { id: "my-documents", label: "Documents", path: "/hrms/my-documents", icon: RiFolderUserFill, visible: always },
  { id: "my-it-assets", label: "IT Assets", path: "/hrms/my-it-assets", icon: RiComputerFill, visible: always },
  { id: "my-grievance", label: "Raise an Issue", path: "/hrms/my-grievance", icon: RiFeedbackFill, visible: always },
  { id: "my-recruitment-requests", label: "Recruitment Requests", path: "/hrms/recruitment-requests", icon: RiFileUserFill, visible: always },
  { id: "company-policies", label: "Company Policies", path: "/hrms/my-company-policies", icon: RiBook2Fill, visible: always },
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
