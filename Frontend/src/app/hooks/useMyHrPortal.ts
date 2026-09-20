import { useLocation } from "react-router";

/**
 * True when the current route is an employee-side "My HR" portal page
 * (`/hrms/my-*`). The shared HR components (Leave, Reimbursements,
 * Documents, IT Assets, Grievance, Company Policies) render their own
 * employee view when this is true - even for HR / Admin users, who reach
 * the same components from their management portal on the plain `/hrms/*`
 * path.
 */
export function useMyHrPortal(): boolean {
  return useLocation().pathname.startsWith("/hrms/my-");
}
