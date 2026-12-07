import { Role } from "@prisma/client";
import { HrmsRequest } from "../middleware/rbac";
import { payrollLevelFor, loadUserAccess, grantsFor } from "./areaAccess";

/**
 * "Employee Master: view and change, everyone" in Access & Roles is the full Employee Master: every person, with the
 * private details, whatever the holder's own department is. Salary stays with Salary & Payroll.
 */
export async function fullEmployeeMaster(req: HrmsRequest): Promise<boolean> {
    const g = (await grantsFor(req)).employees;
    return g?.level === "edit" && g.scope === "ALL";
}

/**
 * Who may see a person's financial and statutory details (bank, PAN, Aadhaar, UAN, addresses and the like):
 * HR, Finance, senior management, and the person themselves. A department head sees the ordinary and emergency
 * details only (owner's decision, 2026-11-27).
 *
 * This looks at who the person is, never at the request: the module guards temporarily treat anyone who may open an
 * area as "HR for this route", which must not open private details.
 */
export async function seesPrivateDetails(req: HrmsRequest, targetEmpno?: string): Promise<boolean> {
    const own = req.user?.employee_id ?? "";
    if (targetEmpno && own === targetEmpno) return true;
    const role = req.user?.role as string;
    if (role === Role.MANAGEMENT || role === Role.SENIOR_MANAGER || role === "DIRECTOR") return true;
    if (req.user?.department_id === "dept-hr" && (role === Role.HR || role === Role.TEAM_LEADER)) return true;
    if ((await loadUserAccess(req.user?.id)).packs.includes("HR")) return true;
    if (await fullEmployeeMaster(req)) return true;
    return (await payrollLevelFor(req)) !== null;
}

/** Everything a department head (or anyone else without the right above) may see of another person. */
const ORDINARY_FIELDS = [
    "EMPNO", "name", "designation", "department", "dateOfJoining", "status", "employmentType", "photoDataUrl", "employeeClass",
    "customShiftStart", "customShiftEnd", "workMode", "contractorId", "presentEmail", "presentMobile", "dateOfBirth", "gender",
    "reportingManagerId", "reportingManagerIds", "bloodGroup", "emergencyContactPerson", "emergencyMobile", "emergencyAddress", "createdAt", "updatedAt",
] as const;

export function ordinaryOnly<T extends object>(employee: T): Record<string, unknown> {
    const source = employee as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const k of ORDINARY_FIELDS) if (k in source) out[k] = source[k];
    out.limitedView = true;
    return out;
}
