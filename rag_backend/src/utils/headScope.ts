import { Role } from "@prisma/client";
import { HrmsRequest } from "../middleware/rbac";
import { effectiveModules, subordinatesOf } from "./areaAccess";

/** A department head, and the person is one of theirs. Needs loadEmployeeContext to have run. */
export const isHeadOf = (req: HrmsRequest, empNo: string): boolean =>
    req.user?.role === Role.TEAM_LEADER && !!empNo && !!req.directReportEmpnos?.has(empNo);

/** Whose records a module shows this person: null for everyone, or the people below them (and themselves). */
export async function peopleInScope(req: HrmsRequest, area: string): Promise<Set<string> | null> {
    const grant = (await effectiveModules(req))[area];
    if (grant && grant.scope === "ALL") return null;
    const me = req.user?.employee_id ?? req.user?.empno ?? "";
    return new Set([...(me ? await subordinatesOf(me) : []), me].filter(Boolean));
}
