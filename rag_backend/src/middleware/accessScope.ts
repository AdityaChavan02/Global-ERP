import { departmentsOf, inDepartment } from "../utils/employeeDepartments";
import { Response, NextFunction } from "express";
import { Role } from "@prisma/client";
import prisma from "../prisma/client";
import { HrmsRequest, isHrDepartmentUser } from "./rbac";

/**
 * Three working levels, whatever the underlying login role is called:
 *   SENIOR  directors / senior management - see everything, including the audit log
 *   MANAGER heads of department (and HR, which is itself a manager) - see attendance
 *           and leave of their own department only, never money
 *   JUNIOR  everyone else - only their own data
 *
 * HR sits above MANAGER only because it runs the company-wide HR screens; HR still
 * holds the Manager level (it is the second approver on every leave).
 */
export type AccessTier = "SENIOR" | "HR" | "MANAGER" | "JUNIOR";

const SENIOR_ROLES: Role[] = [Role.DIRECTOR, Role.MANAGEMENT, Role.SENIOR_MANAGER, Role.SYSTEM_ADMIN];

export function getAccessTier(req: HrmsRequest): AccessTier {
    const role: Role = req.user?.role ?? Role.EMPLOYEE;
    if (SENIOR_ROLES.includes(role)) return "SENIOR";
    if (isHrDepartmentUser(req)) return "HR";
    if (role === Role.TEAM_LEADER || (req.directReportEmpnos?.size ?? 0) > 0) return "MANAGER";
    return "JUNIOR";
}

/** Plain-language label for the three levels. */
export const TIER_LABEL: Record<AccessTier, string> = {
    SENIOR: "Senior",
    HR: "Manager (HR)",
    MANAGER: "Manager",
    JUNIOR: "Junior",
};

/**
 * EMPNOs the requester may see attendance and leave for.
 *   null  -> everyone
 *   list  -> a manager's own department plus their direct reports, and themself
 */
export async function resolveVisibleEmpnos(req: HrmsRequest): Promise<string[] | null> {
    const tier = getAccessTier(req);
    if (tier === "SENIOR" || tier === "HR") return null;
    const self = req.employee?.EMPNO;
    if (tier === "JUNIOR") return self ? [self] : [];

    const me = self
        ? await prisma.employee.findUnique({ where: { EMPNO: self }, select: { department: true, departments: true } })
        : null;
    const rows = await prisma.employee.findMany({
        where: {
            deletedAt: null,
            OR: [
                ...(self ? [{ reportingManagerId: self }] : []),
                ...departmentsOf(me ?? {}).flatMap((d) => inDepartment(d).OR),
            ],
        },
        select: { EMPNO: true },
    });
    const set = new Set(rows.map((r) => r.EMPNO));
    if (self) set.add(self);
    return [...set];
}

/** HR, Senior and Manager levels may use team-wide attendance screens. */
export const requireManagerOrAbove = (req: HrmsRequest, res: Response, next: NextFunction) => {
    if (!req.user?.id) {
        return res.status(401).json({ success: false, message: "Authentication required" });
    }
    if (getAccessTier(req) === "JUNIOR") {
        return res.status(403).json({ success: false, message: "Available to managers and above only" });
    }
    next();
};

/** Money (salary, payslips, CTC) is HR and Senior only - never a department manager. */
export const canSeeFinancials = (req: HrmsRequest): boolean => {
    const t = getAccessTier(req);
    return t === "SENIOR" || t === "HR";
};
