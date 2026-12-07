import type { AreaKey } from "./auth";

/**
 * Which module opens which HR page. The longest matching start of the path wins. A path that matches nothing here
 * (a person's own pages: /hrms/my-..., their payslips, the dashboard, the inbox) is open to everyone who is signed in.
 * The server enforces the same rule on every call; this only stops a person landing on a page that would be empty.
 */
const ROUTE_AREAS: [string, AreaKey][] = [
  ["/hrms/asset-register", "assets"],
  ["/hrms/dashboard", "dashboard"],
  ["/hrms/insights", "insights"],
  ["/hrms/reports", "hr_reports"],
  ["/hrms/employees", "employees"],
  ["/hrms/attendance", "attendance"],
  ["/hrms/phone-punch", "attendance"],
  ["/hrms/late-stay", "late_stay"],
  ["/hrms/performance", "performance"],
  ["/hrms/team-reviews", "performance"],
  ["/hrms/training", "training"],
  ["/hrms/induction", "induction"],
  ["/hrms/employee-records", "records"],
  ["/hrms/manpower", "manpower"],
  ["/hrms/recruitment", "recruitment"],
  ["/hrms/onboarding", "onboarding"],
  ["/hrms/offer-letters", "recruitment"],
  ["/hrms/salary-decisions", "salary_decisions"],
  ["/hrms/payroll", "payroll"],
  ["/hrms/advances", "payroll"],
  ["/hrms/reimbursement", "payroll"],
  ["/hrms/leave", "leave"],
  ["/hrms/documents", "documents"],
  ["/hrms/grievance", "grievance"],
  ["/hrms/company-policies", "policies"],
  ["/hrms/policy", "policies"],
  ["/hrms/exit/no-dues", "exit_nodues"],
  ["/hrms/exit/settlement", "exit_settlement"],
  ["/hrms/exit", "separation"],
  ["/hrms/contractors", "contractors"],
  ["/hrms/company-settings", "company_settings"],
  ["/hrms/access", "access_roles"],
];

/** The module a path needs, or null when the page is open to every signed-in person. */
export function areaForPath(pathname: string): AreaKey | null {
  let best: [string, AreaKey] | null = null;
  for (const entry of ROUTE_AREAS) {
    const [prefix] = entry;
    if ((pathname === prefix || pathname.startsWith(prefix + "/")) && (!best || prefix.length > best[0].length)) best = entry;
  }
  // A person's own salary page under an employee record needs payroll; the rest of the record needs Employee Master.
  if (best && best[1] === "employees" && /^\/hrms\/employees\/[^/]+\/salary/.test(pathname)) return "payroll";
  return best ? best[1] : null;
}
