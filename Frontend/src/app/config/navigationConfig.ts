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
  type RemixiconComponentType,
} from "@remixicon/react";
import { CurrentUser, canReadEmployeeMaster, isHr } from "../utils/auth";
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
  { id: "structural-dashboard", label: "Structural Dashboard", path: "/structural-dashboard", icon: RiScales3Fill, visible: (u) => departmentLabel(u?.department_id) === "Structural" },
  { id: "architecture-dashboard", label: "Architecture Dashboard", path: "/architecture-dashboard", icon: RiCompasses2Fill, visible: (u) => departmentLabel(u?.department_id) === "Architecture" },
  { id: "mechanical-dashboard", label: "Mechanical Dashboard", path: "/mechanical-dashboard", icon: RiToolsFill, visible: (u) => departmentLabel(u?.department_id) === "Mechanical" },
  { id: "electrical-dashboard", label: "Electrical Dashboard", path: "/electrical-dashboard", icon: RiFlashlightFill, visible: (u) => departmentLabel(u?.department_id) === "Electrical" },
  { id: "plumbing-dashboard", label: "Plumbing Dashboard", path: "/plumbing-dashboard", icon: RiDropFill, visible: (u) => departmentLabel(u?.department_id) === "Plumbing" },
  { id: "delivery-head-dashboard", label: "Delivery Head Dashboard", path: "/delivery-head-dashboard", icon: RiTruckFill, visible: (u) => u?.department_id === "dept-delivery" },
];

// Design Department: a "Projects" entry for the 5 drawing-register
// sub-departments. Opens the project list -> a project's Drawing Register.
const DESIGN_DEPT_LABELS = ["Architecture", "Structural", "Mechanical", "Electrical", "Plumbing"];
export const DESIGN_ITEMS: NavItem[] = [
  {
    id: "design-projects",
    label: "Projects",
    path: "/design/projects",
    icon: RiPencilRulerFill,
    visible: (u) => DESIGN_DEPT_LABELS.includes(departmentLabel(u?.department_id)),
  },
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
  {
    id: "hr-dashboard-group",
    label: "",
    items: [
      { id: "hr-dashboard", label: "HR Dashboard", path: "/hrms/dashboard", icon: RiLineChartFill, visible: isHr },
      { id: "hr-employees", label: "Employee Master", path: "/hrms/employees", icon: RiTeamFill, visible: canReadEmployeeMaster },
    ]
  },
  {
    id: "hr-recruitment-group",
    label: "",
    items: [
      // Recruitment Tracker is now just Roles + the role drawer. Every form,
      // application, feedback and offer letter moved to Forms & Logs.
      { id: "hr-recruitment", label: "Recruitment Tracker", path: "/hrms/recruitment", icon: RiUserSearchFill, visible: isHr },
      { id: "hr-recruitment-logs", label: "Forms & Logs", path: "/hrms/recruitment-logs", icon: RiInboxArchiveFill, visible: isHr },
    ]
  },
  {
    id: "hr-onboarding-group",
    label: "Onboarding",
    icon: RiUserFollowFill,
    items: [
      { id: "hr-onboarding", label: "Onboarding", path: "/hrms/onboarding", icon: RiUserAddFill, visible: isHr },
      // F8: IT Asset Issuance is a step at the end of onboarding, once the
      // joining date is confirmed - not a freestanding Employment tool.
      { id: "hr-it-asset", label: "IT Asset Issuance", path: "/hrms/it-assets", icon: RiMacbookFill, visible: isHr },
    ]
  },
  {
    id: "hr-employment-group",
    label: "Employment",
    icon: RiBriefcase4Fill,
    items: [
      { id: "hr-payroll", label: "Salary & Payroll", path: "/hrms/payroll", icon: RiMoneyRupeeCircleFill, visible: isHr },
      { id: "hr-reimbursement", label: "Reimbursements", path: "/hrms/reimbursement", icon: RiRefund2Fill, visible: isHr },
      { id: "hr-leave", label: "Leave Management", path: "/hrms/leave", icon: RiCalendarCloseFill, visible: isHr },
      { id: "hr-attendance", label: "Attendance", path: "/hrms/attendance/compliance", icon: RiCalendarCheckFill, visible: isHr },
      { id: "hr-biometric", label: "Biometric Devices", path: "/hrms/attendance/biometric", icon: RiFingerprintFill, visible: isHr },
      { id: "hr-documents", label: "Document Center", path: "/hrms/documents", icon: RiFileList3Fill, visible: isHr },
      { id: "hr-grievance", label: "Issue Management", path: "/hrms/grievance", icon: RiErrorWarningFill, visible: isHr },
      { id: "hr-company-policies", label: "Company Policies", path: "/hrms/company-policies", icon: RiBookletFill, visible: isHr },
      { id: "hr-policy", label: "Policy Configuration", path: "/hrms/policy", icon: RiFileSettingsFill, visible: isHr },
    ]
  },
  {
    id: "hr-exit-group",
    label: "Separation",
    icon: RiLogoutCircleRFill,
    items: [
      { id: "hr-exit-overview", label: "Exit Overview", path: "/hrms/exit", icon: RiLogoutBoxFill, visible: isHr },
      { id: "hr-exit-checklist", label: "Exit Checklist", path: "/hrms/exit/checklist", icon: RiSurveyFill, visible: isHr },
      { id: "hr-exit-interview", label: "Exit Interview", path: "/hrms/exit/interview", icon: RiChatVoiceFill, visible: isHr },
      { id: "hr-exit-handover", label: "Handover", path: "/hrms/exit/handover", icon: RiFileTransferFill, visible: isHr },
      { id: "hr-exit-nodues", label: "No Dues Clearance", path: "/hrms/exit/no-dues", icon: RiShieldCheckFill, visible: isHr },
      { id: "hr-exit-settlement", label: "Full & Final Settlement", path: "/hrms/exit/settlement", icon: RiSafe2Fill, visible: isHr },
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
