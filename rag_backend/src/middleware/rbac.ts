import { Response, NextFunction } from "express";
import { Role } from "@prisma/client";
import prisma from "../prisma/client";
import { AuthRequest } from "./authMiddleware";

export interface HrmsRequest extends AuthRequest {
    employee?: { EMPNO: string; reportingManagerId: string | null; status: string } | null;
    directReportEmpnos?: Set<string>;
}

/**
 * authMiddleware (see ./authMiddleware.ts) only *populates* req.user when a
 * valid token is present — it never rejects, because several legacy routes
 * rely on "proceed as guest" behavior. Every HRMS route sits behind this
 * stricter gate in addition to authMiddleware.
 */
export const requireAuth = (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user?.id) {
        return res.status(401).json({ success: false, message: "Authentication required" });
    }
    next();
};

/**
 * Vertical access control: only the listed roles may proceed. Role is read
 * from the (short-lived, 15-min) JWT payload, defaulting to the least
 * privileged role if absent so a malformed/legacy token never grants access.
 */
export const requireRole = (...roles: Role[]) => {
    return (req: AuthRequest, res: Response, next: NextFunction) => {
        if (!req.user?.id) {
            return res.status(401).json({ success: false, message: "Authentication required" });
        }
        const role: Role = req.user.role ?? Role.EMPLOYEE;
        if (!roles.includes(role)) {
            return res.status(403).json({ success: false, message: "You do not have permission to access this resource" });
        }
        next();
    };
};

/**
 * Loads the requesting user's own Employee row (if any) and the EMPNOs of
 * their direct reports, so downstream ownership checks don't each re-query
 * the database. HR/Admin accounts frequently have no Employee row at all
 * (they are system/back-office logins, not necessarily onboarded staff) —
 * that is expected, not an error.
 */
export const loadEmployeeContext = async (req: HrmsRequest, res: Response, next: NextFunction) => {
    try {
        if (!req.user?.employee_id) {
            req.employee = null;
            req.directReportEmpnos = new Set();
            return next();
        }
        const employee = await prisma.employee.findUnique({
            where: { EMPNO: req.user.employee_id },
            select: { EMPNO: true, reportingManagerId: true, status: true },
        });
        req.employee = employee;
        if (employee) {
            const reports = await prisma.employee.findMany({
                where: { reportingManagerId: employee.EMPNO },
                select: { EMPNO: true },
            });
            req.directReportEmpnos = new Set(reports.map((r) => r.EMPNO));
        } else {
            req.directReportEmpnos = new Set();
        }
        next();
    } catch (error) {
        console.error("[RBAC] Failed to load employee context:", error);
        res.status(500).json({ success: false, message: "Failed to resolve requester context" });
    }
};

type OwnershipOptions = {
    /** Allow the resource owner's reporting manager through too — opt in only
     * for the specific manager-scoped views the spec names (approval queues,
     * team attendance summary), never as a blanket default. */
    allowManagerOfTarget?: boolean;
};

/**
 * Row-level ownership check (HRMS spec Section 3.2):
 *   HR/Admin              -> always allowed
 *   Self                  -> allowed if the resource belongs to the requester
 *   Reporting manager      -> allowed ONLY when allowManagerOfTarget is set
 */
export const canAccessEmployeeResource = (
    req: HrmsRequest,
    targetEmpno: string,
    options: OwnershipOptions = {}
): boolean => {
    const role: Role = req.user?.role ?? Role.EMPLOYEE;
    if (role === Role.HR || role === Role.ADMIN) return true;
    if (req.employee?.EMPNO === targetEmpno) return true;
    if (options.allowManagerOfTarget && req.directReportEmpnos?.has(targetEmpno)) return true;
    return false;
};

export type EmployeeAccessLevel = "FULL" | "BASIC" | "NONE";

/**
 * Like canAccessEmployeeResource, but also tells the caller HOW MUCH they
 * may see — some HRMS views (Employee Master 5.1) grant a reporting manager
 * only a "basic fields" subset of a direct report's record, never the full
 * row. Controllers use this to decide which fields to project, not just
 * whether to allow the request through.
 */
export const getEmployeeAccessLevel = (
    req: HrmsRequest,
    targetEmpno: string
): EmployeeAccessLevel => {
    const role: Role = req.user?.role ?? Role.EMPLOYEE;
    if (role === Role.HR || role === Role.ADMIN) return "FULL";
    if (req.employee?.EMPNO === targetEmpno) return "FULL";
    if (req.directReportEmpnos?.has(targetEmpno)) return "BASIC";
    return "NONE";
};

/**
 * Express middleware form of canAccessEmployeeResource for routes shaped as
 * /resource/:empno (or any param/body field holding the target EMPNO).
 * Must run after loadEmployeeContext.
 */
export const requireEmployeeOwnership = (
    paramName: string,
    options: OwnershipOptions = {}
) => {
    return (req: HrmsRequest, res: Response, next: NextFunction) => {
        const rawParam = req.params[paramName];
        const targetEmpno = Array.isArray(rawParam) ? rawParam[0] : rawParam;
        if (!targetEmpno) {
            return res.status(400).json({ success: false, message: `Missing ${paramName} parameter` });
        }
        if (!canAccessEmployeeResource(req, targetEmpno, options)) {
            return res.status(403).json({ success: false, message: "You do not have permission to access this resource" });
        }
        next();
    };
};
