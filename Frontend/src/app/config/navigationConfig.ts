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
  RiCheckboxCircleFill,
  type RemixiconComponentType,
} from "@remixicon/react";
import { CurrentUser, canReadEmployeeMaster, canManageCompanySettings, isHr, isManagerOrAbove, isSenior, hasArea, managesArea, worksFor } from "../utils/auth";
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

/** A contractor's employee is paid by the contractor, so has no pay screens here. */
const ownPay = (u: CurrentUser | null) => !u?.contract_worker;
const always = () => true;
/** Admin and HR only until the server releases these to everyone (rag_backend utils/preview.ts). */
function released(rule: (u: CurrentUser | null) => boolean) { return (u: CurrentUser | null) => hasArea(u, "hr_preview") && rule(u); }
/** Whoever has something to approve: managers, and Finance & HR. */
const decides = (u: CurrentUser | null) => isManagerOrAbove(u) || hasArea(u, "attendance") || hasArea(u, "payroll");

/** Assets: whoever Access & Roles gives the Assets module. */
const seesAssets = (u: CurrentUser | null) => hasArea(u, "assets");

/** The Assets space has its own sidebar. Whoever holds the Assets module sees all of it; employees see theirs under My HR. */
export const ASSET_ITEMS: NavItem[] = [
  { id: "as-dashboard", label: "Asset Dashboard", path: "/hrms/asset-register", icon: RiDashboard3Fill, visible: seesAssets },
  { id: "as-company", label: "Asset Master", path: "/hrms/asset-register/company", icon: RiComputerFill, visible: seesAssets },
  { id: "as-employee", label: "Employee Assets", path: "/hrms/asset-register/employees", icon: RiTeamFill, visible: seesAssets },
  { id: "as-maintenance", label: "Maintenance Schedule", path: "/hrms/asset-register/maintenance", icon: RiToolsFill, visible: seesAssets },
  { id: "as-consumables", label: "Consumables", path: "/hrms/asset-register/consumables", icon: RiStackFill, visible: seesAssets },
];

/** Training has its own space on the dark rail, apart from HR. */
export const TRAINING_ITEMS: NavItem[] = [
  { id: "tr-staff", label: "Staff training", path: "/hrms/training", icon: RiStarFill, visible: (u) => hasArea(u, "training") },
  { id: "tr-skills", label: "Skill matrix", path: "/hrms/training/skills", icon: RiStarFill, visible: released((u) => hasArea(u, "training")) },
  { id: "tr-needs", label: "Training needs", path: "/hrms/forms/training_need", icon: RiStarFill, visible: released((u) => hasArea(u, "training")) },
  { id: "tr-attendance", label: "Attendance sheets", path: "/hrms/forms/training_attendance", icon: RiCalendarCheckFill, visible: released((u) => hasArea(u, "training")) },
  { id: "tr-students", label: "Students", path: "/hrms/training/students", icon: RiTeamFill, visible: released((u) => hasArea(u, "training")) },
  { id: "tr-batches", label: "Courses and batches", path: "/hrms/training/batches", icon: RiCalendarCheckFill, visible: released((u) => hasArea(u, "training")) },
  { id: "tr-fees", label: "Student fees", path: "/hrms/forms/student_fee", icon: RiMoneyRupeeCircleFill, visible: released((u) => hasArea(u, "training")) },
];

// Top-level items: the employee's own work, shown flat and first.
export const OVERVIEW_ITEMS: NavItem[] = [
  { id: "dashboard", label: "Dashboard", path: "/dashboard", icon: RiDashboardHorizontalFill, visible: always },
  { id: "inbox", label: "Inbox", path: "/inbox", icon: RiInboxFill, visible: always },
  { id: "audit", label: "Audit Log", path: "/audit", icon: RiFileHistoryFill, visible: always },
];

// Senior management and the Director see a short menu: the numbers, the people (with the reports on the same page), decisions, and the inbox.
// Everything else stays reachable from inside these screens, not from the menu.
export const isDirectorUser = (u: CurrentUser | null) => u?.role === "DIRECTOR" || u?.role === "MANAGEMENT";
export const DIRECTOR_ITEMS: NavItem[] = [
  { id: "dir-insights", label: "Insights", path: "/hrms/insights", icon: RiBarChartBoxFill, visible: always },
  {
    id: "dir-people", label: "People", path: "/hrms/dashboard", icon: RiTeamFill, visible: always,
    children: [
      { id: "dir-employees", label: "Employee Master", path: "/hrms/employees", icon: RiTeamFill, visible: (u) => hasArea(u, "employees") },
      { id: "dir-attendance", label: "Attendance", path: "/hrms/attendance/compliance", icon: RiCalendarCheckFill, visible: (u) => hasArea(u, "attendance") },
      { id: "dir-punch-places", label: "Punch Places", path: "/hrms/punch-places", icon: RiFingerprintFill, visible: (u) => hasArea(u, "attendance") },
      { id: "dir-leave", label: "Leave", path: "/hrms/leave", icon: RiCalendarCloseFill, visible: (u) => hasArea(u, "leave") },
      { id: "dir-org", label: "Organisation Chart", path: "/hrms/org-chart", icon: RiTeamFill, visible: released(always) },
      { id: "dir-mis", label: "HR Monthly MIS", path: "/hrms/mis", icon: RiBarChartBoxFill, visible: released((u) => hasArea(u, "dashboard") || hasArea(u, "insights") || hasArea(u, "hr_reports")) },
      { id: "dir-performance", label: "Performance", path: "/hrms/performance", icon: RiStarFill, visible: (u) => hasArea(u, "performance") },
      { id: "dir-recruitment", label: "Recruitment", path: "/hrms/recruitment", icon: RiUserSearchFill, visible: (u) => hasArea(u, "recruitment") },
    ],
  },
  { id: "dir-assets", label: "Assets", path: "/hrms/asset-register", icon: RiComputerFill, visible: seesAssets },
  { id: "dir-mgmt-tasks", label: "Tasks", path: "/hrms/my-mgmt-tasks", icon: RiTodoFill, visible: (u) => hasArea(u, "mgmt_tasks") },
  { id: "dir-forms", label: "My Forms", path: "/hrms/forms", icon: RiFileList3Fill, visible: released(always) },
  { id: "dir-decisions", label: "Decisions", path: "/decisions", icon: RiCheckboxCircleFill, visible: always },
  { id: "dir-inbox", label: "Inbox", path: "/inbox", icon: RiInboxFill, visible: always },
];

// Work and Finance spaces: only for whoever Access & Roles gives the "Work modules" / "Finance modules" module (nobody by default).
const dev = (id: string, label: string, path: string, icon: NavIcon): NavItem => ({ id, label, path, icon, visible: (u) => hasArea(u, id.startsWith("fin-") ? "finance_modules" : "work_modules") });
export const DEPARTMENT_ITEMS: NavItem[] = [
  dev("wk-admin", "Admin", "/admin-dashboard", RiBuilding2Fill),
  dev("wk-export", "Export", "/export-dashboard", RiShipFill),
  dev("wk-procurement", "Procurement", "/procurement-dashboard", RiShoppingCartFill),
  dev("wk-vendors", "Vendor Management", "/vendor-management", RiStore2Fill),
  dev("wk-pmg", "PMG Dashboard", "/pmg-dashboard", RiBarChartBoxFill),
  dev("wk-pmg-projects", "PMG Projects", "/pmg-projects", RiTodoFill),
  dev("wk-pmg-deliverables", "Master Deliverables", "/pmg/master-deliverables", RiStackFill),
  dev("wk-pmg-vendors", "Vendor Master Data", "/pmg/vendor-master-data", RiBuilding4Fill),
  dev("wk-mechanical", "Mechanical", "/mechanical-dashboard", RiToolsFill),
  dev("wk-design", "Design Projects", "/design/projects", RiPencilRulerFill),
  dev("wk-delivery", "Delivery Head", "/delivery-head-dashboard", RiTruckFill),
];
export const ERP_ITEMS: NavItem[] = [
  { id: "erp-tally", label: "Tally connection", path: "/erp/tally", icon: RiFileTransferFill, visible: (u) => hasArea(u, "erp_modules") },
  { id: "erp-tally-data", label: "Tally data", path: "/erp/tally-data", icon: RiFileList3Fill, visible: (u) => hasArea(u, "erp_modules") },
  { id: "erp-tally-send", label: "Send to Tally", path: "/erp/tally-send", icon: RiFileTransferFill, visible: (u) => hasArea(u, "erp_modules") },
];
export const FINANCE_ITEMS: NavItem[] = [
  dev("fin-dashboard", "Finance Dashboard", "/finance-dashboard", RiLineChartFill),
  dev("fin-billing", "Project Billing", "/finance/billing", RiBillFill),
  dev("fin-collections", "Collections", "/finance/collections", RiHandCoinFill),
  dev("fin-claims", "Travel Claims", "/finance/travel-claims", RiRefundFill),
  dev("fin-travel", "Travel Analytics", "/finance/travel-analytics", RiFlightTakeoffFill),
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
      { id: "hr-decisions", label: "Decisions", path: "/decisions", icon: RiCheckboxCircleFill, visible: (u) => decides(u) },
      { id: "hr-assets", label: "Assets", path: "/hrms/asset-register", icon: RiComputerFill, visible: seesAssets },
      { id: "hr-mgmt-tasks", label: "Tasks", path: "/hrms/mgmt-tasks", icon: RiTodoFill, visible: (u) => hasArea(u, "mgmt_tasks") },
      { id: "hr-dashboard", label: "HR Dashboard", path: "/hrms/dashboard", icon: RiLineChartFill, visible: (u) => hasArea(u, "dashboard") },
      { id: "hr-insights", label: "Management Insights", path: "/hrms/insights", icon: RiBarChartBoxFill, visible: (u) => hasArea(u, "insights") },
      { id: "hr-employees", label: "Employee Master", path: "/hrms/employees", icon: RiTeamFill, visible: (u) => hasArea(u, "employees") },
      { id: "hr-attendance", label: "Attendance", path: "/hrms/attendance/compliance", icon: RiCalendarCheckFill, visible: (u) => hasArea(u, "attendance") },
      { id: "hr-leave", label: "Leave Management", path: "/hrms/leave", icon: RiCalendarCloseFill, visible: (u) => hasArea(u, "leave") },
      // Waiver Requests is a tab in Leave Management; it only stays here for people who handle waivers but not leave.
      { id: "hr-late-stay", label: "Waiver Requests", path: "/hrms/late-stay", icon: RiTimeFill, visible: (u) => hasArea(u, "late_stay") && !hasArea(u, "leave") },
    ]
  },
  {
    id: "hr-pay-group",
    label: "Pay",
    icon: RiMoneyRupeeCircleFill,
    items: [
      { id: "hr-payroll", label: "Salary & Payroll", path: "/hrms/payroll", icon: RiMoneyRupeeCircleFill, visible: (u) => hasArea(u, "payroll") },
      { id: "hr-gratuity", label: "Gratuity", path: "/hrms/gratuity", icon: RiMoneyRupeeCircleFill, visible: (u) => hasArea(u, "payroll") },
      { id: "hr-advances", label: "Advance Deduction", path: "/hrms/advances", icon: RiMoneyRupeeCircleFill, visible: (u) => hasArea(u, "payroll") },
      { id: "hr-reimbursement", label: "Reimbursements", path: "/hrms/reimbursement", icon: RiRefund2Fill, visible: (u) => hasArea(u, "payroll") },
      { id: "hr-salary-decisions", label: "Salary Decisions", path: "/hrms/salary-decisions", icon: RiMoneyDollarCircleFill, visible: (u) => hasArea(u, "salary_decisions") },
    ]
  },
  {
    id: "hr-hiring-group",
    label: "Hiring",
    icon: RiUserSearchFill,
    items: [
      { id: "hr-manpower", label: "Manpower Requisition", path: "/hrms/manpower", icon: RiUserSearchFill, visible: (u) => hasArea(u, "manpower") },
      { id: "hr-recruitment", label: "Recruitment Tracker", path: "/hrms/recruitment", icon: RiUserSearchFill, visible: (u) => hasArea(u, "recruitment") },
      { id: "hr-recruitment-logs", label: "Forms & Logs", path: "/hrms/recruitment-logs", icon: RiInboxArchiveFill, visible: (u) => hasArea(u, "recruitment") },
      { id: "hr-candidate-reviews", label: "Candidate Reviews", path: "/hrms/forms/candidate_review", icon: RiUserSearchFill, visible: released((u) => hasArea(u, "recruitment")) },
      { id: "hr-onboarding", label: "Onboarding", path: "/hrms/onboarding", icon: RiUserAddFill, visible: (u) => hasArea(u, "onboarding") },
      { id: "hr-induction", label: "Induction", path: "/hrms/induction", icon: RiTeamFill, visible: (u) => hasArea(u, "induction") },
    ]
  },
  {
    id: "hr-team-group",
    label: "Team",
    icon: RiStarFill,
    items: [
      { id: "hr-reviews", label: "Reviews", path: "/hrms/team-reviews", icon: RiStarFill, visible: (u) => hasArea(u, "performance") },
      { id: "hr-kra", label: "KRA / KPI Master", path: "/hrms/forms/kra_library", icon: RiStarFill, visible: released((u) => hasArea(u, "performance")) },
      { id: "hr-appraisals", label: "KRA Appraisals", path: "/hrms/forms/appraisal", icon: RiStarFill, visible: released((u) => hasArea(u, "performance")) },
      { id: "hr-probation", label: "Probation Reviews", path: "/hrms/forms/probation", icon: RiStarFill, visible: released((u) => hasArea(u, "performance")) },
      { id: "hr-org", label: "Organisation Chart", path: "/hrms/org-chart", icon: RiTeamFill, visible: released((u) => hasArea(u, "dashboard") || hasArea(u, "insights") || hasArea(u, "hr_reports")) },
      { id: "hr-mis", label: "HR Monthly MIS", path: "/hrms/mis", icon: RiBarChartBoxFill, visible: released((u) => hasArea(u, "dashboard") || hasArea(u, "insights") || hasArea(u, "hr_reports")) },
      { id: "hr-dsi", label: "DSI Records", path: "/hrms/dsi-records", icon: RiStarFill, visible: (u) => isHr(u) || isManagerOrAbove(u) },
      { id: "hr-records", label: "Uniform, Shoes, ID Cards", path: "/hrms/employee-records", icon: RiShieldCheckFill, visible: (u) => hasArea(u, "records") },
      { id: "hr-punch-places", label: "Punch Places", path: "/hrms/punch-places", icon: RiFingerprintFill, visible: (u) => managesArea(u, "attendance") || worksFor(u, "payroll") || u?.role === "TEAM_LEADER" },
      { id: "hr-reports", label: "HR Reports", path: "/hrms/reports", icon: RiBarChartBoxFill, visible: (u) => hasArea(u, "hr_reports") && !hasArea(u, "dashboard") },
    ]
  },
  {
    id: "hr-services-group",
    label: "Services and Exit",
    icon: RiFileList3Fill,
    items: [
      { id: "hr-documents", label: "Document Center", path: "/hrms/documents", icon: RiFileList3Fill, visible: (u) => hasArea(u, "documents") },
      { id: "hr-grievance", label: "Issue Management", path: "/hrms/grievance", icon: RiErrorWarningFill, visible: (u) => hasArea(u, "grievance") },
      { id: "hr-company-policies", label: "Company Policies", path: "/hrms/company-policies", icon: RiBookletFill, visible: (u) => hasArea(u, "policies") },
      { id: "hr-exit-overview", label: "Exit", path: "/hrms/exit", icon: RiLogoutBoxFill, visible: (u) => hasArea(u, "separation") },
      { id: "hr-handover", label: "Handover Forms", path: "/hrms/forms/handover", icon: RiFileList3Fill, visible: released((u) => hasArea(u, "separation")) },
      { id: "hr-exit-notes", label: "Exit Interview Notes", path: "/hrms/forms/exit_review", icon: RiFileList3Fill, visible: released((u) => hasArea(u, "separation")) },
      // Finance's own screens: the same area that grants the settlement.
      { id: "hr-exit-nodues", label: "No Dues Clearance", path: "/hrms/exit/no-dues", icon: RiShieldCheckFill, visible: (u) => hasArea(u, "exit_settlement") },
      { id: "hr-exit-settlement", label: "Full & Final Settlement", path: "/hrms/exit/settlement", icon: RiSafe2Fill, visible: (u) => hasArea(u, "exit_settlement") },
    ]
  },
  // Not a drop-down any more: the dark rail shows these as its own Settings button (and Audit Log, Help).
  {
    id: "hr-setup-group",
    label: "Settings",
    icon: RiSettings4Fill,
    items: [
      { id: "hr-policy", label: "Settings", path: "/hrms/policy", icon: RiFileSettingsFill, visible: (u) => hasArea(u, "policies") },
      { id: "hr-access", label: "Access & Roles", path: "/hrms/access", icon: RiShieldKeyholeFill, visible: (u) => hasArea(u, "access_roles") },
      { id: "hr-contractors", label: "Contractors", path: "/hrms/contractors", icon: RiTeamFill, visible: (u) => hasArea(u, "contractors") },
      { id: "hr-company-settings", label: "Company Settings", path: "/hrms/company-settings", icon: RiSettings4Fill, visible: (u) => hasArea(u, "company_settings") },
    ]
  }
];

/** Audit Log: its own button on the dark rail, for those allowed to see it. */
export const AUDIT_ITEM: NavItem = { id: "hr-audit", label: "Audit Log", path: "/audit", icon: RiFileHistoryFill, visible: (u) => !!(u?.areas as Record<string, string> | undefined)?.audit_log };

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
  { id: "my-salary-payslips", label: "Salary and Payslips", path: "/hrms/salary-payslips", icon: RiMoneyDollarBoxFill, visible: ownPay },
  { id: "my-leave", label: "Leave", path: "/hrms/my-leave", icon: RiCalendar2Fill, visible: always },
  { id: "my-holidays", label: "Holidays", path: "/hrms/my-holidays", icon: RiCalendarCheckFill, visible: always },

  { id: "my-reimbursement", label: "Reimbursements", path: "/hrms/my-reimbursement", icon: RiRefundFill, visible: ownPay },
  { id: "my-attendance", label: "Attendance", path: "/hrms/my-attendance", icon: RiTimeFill, visible: always },
  // Only people an administrator has switched on for punching with their phone see it.
  { id: "my-punch", label: "Phone Punch", path: "/hrms/my-punch", icon: RiFingerprintFill, visible: (u) => !!u?.phonePunch },
  { id: "my-late-stay", label: "Late Arrival Waiver", path: "/hrms/my-late-stay", icon: RiTimeFill, visible: always },
  { id: "my-arrear", label: "Arrear Request", path: "/hrms/my-arrear", icon: RiCalendarCheckFill, visible: always },
  { id: "my-decisions", label: "Decisions", path: "/decisions", icon: RiCheckboxCircleFill, visible: (u) => decides(u) },
  { id: "my-trainings", label: "My Trainings", path: "/hrms/my-trainings", icon: RiStarFill, visible: always },
  { id: "my-forms", label: "My Forms", path: "/hrms/forms", icon: RiStarFill, visible: released(always) },
  { id: "my-team-skills", label: "Team skills", path: "/hrms/training/skills", icon: RiStarFill, visible: (u) => hasArea(u, "team_skills") && !hasArea(u, "training") },
  { id: "my-mgmt-tasks", label: "Tasks", path: "/hrms/my-mgmt-tasks", icon: RiTodoFill, visible: (u) => hasArea(u, "mgmt_tasks") },
  { id: "my-dsi", label: "DSI", path: "/hrms/my-dsi", icon: RiStarFill, visible: (u) => (u as { features?: { dsi?: boolean } } | null)?.features?.dsi !== false },
  { id: "my-performance", label: "Performance Review", path: "/hrms/my-performance", icon: RiStarFill, visible: always },
  { id: "my-induction", label: "My Induction", path: "/hrms/my-induction", icon: RiTeamFill, visible: always },
  { id: "my-documents", label: "Documents", path: "/hrms/my-documents", icon: RiFolderUserFill, visible: always },
  // Managers and senior management only, for now.
  { id: "my-it-assets", label: "Assets", path: "/hrms/my-it-assets", icon: RiComputerFill, visible: (u) => isManagerOrAbove(u) },
  { id: "my-grievance", label: "Raise an Issue", path: "/hrms/my-grievance", icon: RiFeedbackFill, visible: always },
  { id: "company-policies", label: "Company Policies", path: "/hrms/my-company-policies", icon: RiBook2Fill, visible: always },
  { id: "my-inbox", label: "Inbox", path: "/inbox", icon: RiInboxFill, visible: always },
];

/**
 * My HR in a few headings instead of one long list: drop-downs in the computer sidebar, cards on a phone. "Time" is
 * left out on a phone, where it has its own tab.
 */
export const MY_HR_GROUPS: { id: string; label: string; ids: string[] }[] = [
  { id: "decide", label: "Approvals", ids: ["my-decisions"] },
  { id: "time", label: "Time", ids: ["my-attendance", "my-leave", "my-holidays", "my-late-stay", "my-arrear", "my-punch"] },
  { id: "pay", label: "Pay", ids: ["my-salary-payslips", "my-reimbursement"] },
  { id: "work", label: "Work and growth", ids: ["my-dashboard", "my-mgmt-tasks", "my-dsi", "my-performance", "my-trainings", "my-team-skills", "my-forms", "my-induction"] },
  { id: "records", label: "Documents and assets", ids: ["my-documents", "my-it-assets"] },
  { id: "help", label: "Company and help", ids: ["company-policies", "my-grievance"] },
];

export function myHrSections(user: CurrentUser | null): { id: string; label: string; items: NavItem[] }[] {
  const mine = visibleItems(MY_HR_ITEMS, user);
  return MY_HR_GROUPS.map((g) => ({ id: g.id, label: g.label, items: g.ids.map((id) => mine.find((i) => i.id === id)).filter(Boolean) as NavItem[] }))
    .filter((g) => g.items.length > 0);
}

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
