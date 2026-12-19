import { departmentsOf, inAnyDepartment } from "../utils/employeeDepartments";
import { Response, NextFunction } from "express";
import { Role } from "@prisma/client";
import prisma from "../prisma/client";
import { AuthRequest } from "./authMiddleware";

export interface HrmsRequest extends AuthRequest {
    employee?: { EMPNO: string; reportingManagerId: string | null; status: string; department?: string | null } | null;
    directReportEmpnos?: Set<string>;
}

/**
 * authMiddleware (see ./authMiddleware.ts) only *populates* req.user when a
 * valid token is present - it never rejects, because several legacy routes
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
 * Privileged HRMS roles are bound to their owning department.  This keeps a
 * role from accidentally turning an Admin-department account into an HR
 * account (or the reverse) when user data is seeded or maintained.
 */
export const isHrDepartmentUser = (req: AuthRequest): boolean => {
    if (!req.user) return false;
    // A person who holds the module this route belongs to is allowed through the HR checks inside that route's handlers (and only there).
    if ((req as { moduleElevated?: boolean }).moduleElevated === true) return true;
    const role = req.user.role;
    const dept = (req.user.department_id || "").toLowerCase();
    return (
        role === Role.HR ||
        role === Role.ADMIN ||
        role === Role.DIRECTOR ||
        role === Role.SYSTEM_ADMIN ||
        dept === "dept-hr" ||
        dept === "hr" ||
        dept === "human resources" ||
        dept === "dept-admin" ||
        dept === "admin"
    );
};

/**
 * Read-only "see everything" access: the Admin department plus senior management
 * (directors, senior managers, management). Writes stay with HR.
 */
export const isAdminDepartmentUser = (req: AuthRequest): boolean => {
    if (!req.user) return false;
    const role = req.user.role;
    const dept = (req.user.department_id || "").toLowerCase();
    return (
        role === Role.ADMIN ||
        role === Role.DIRECTOR ||
        role === Role.SENIOR_MANAGER ||
        role === Role.MANAGEMENT ||
        role === Role.SYSTEM_ADMIN ||
        dept === "dept-admin" ||
        dept === "admin"
    );
};

/** HR owns HRMS management functions. */
export const requireHrDepartment = (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user?.id) {
        return res.status(401).json({ success: false, message: "Authentication required" });
    }
    if (!isHrDepartmentUser(req)) {
        return res.status(403).json({ success: false, message: "This action is available to the HR department only" });
    }
    next();
};

/**
 * Employee Master is the sole shared HRMS resource: HR can manage it and
 * Admin can read every row.  Other HRMS resources remain HR-only.
 */
export const requireEmployeeMasterReadAccess = (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user?.id) {
        return res.status(401).json({ success: false, message: "Authentication required" });
    }
    if (!isHrDepartmentUser(req) && !isAdminDepartmentUser(req)) {
        return res.status(403).json({ success: false, message: "Employee Master is available to the HR and Admin departments only" });
    }
    next();
};

/** Employee Master list access also preserves the existing manager-only view. */
export const requireEmployeeMasterListAccess = async (req: HrmsRequest, res: Response, next: NextFunction) => {
    if (!req.user?.id) {
        return res.status(401).json({ success: false, message: "Authentication required" });
    }
    if (isHrDepartmentUser(req) || isAdminDepartmentUser(req) || (req.directReportEmpnos?.size ?? 0) > 0
        // Loaded here, because areaAccess itself uses this file.
        || (await (await import("../utils/profileVisibility")).fullEmployeeMaster(req).catch(() => false))) {
        return next();
    }
    return res.status(403).json({ success: false, message: "You do not have permission to list employees" });
};

/**
 * Loads the requesting user's own Employee row (if any) and the EMPNOs of
 * their direct reports, so downstream ownership checks don't each re-query
 * the database. HR accounts frequently have no Employee row at all
 * (they are system/back-office logins, not necessarily onboarded staff) -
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
            select: { EMPNO: true, reportingManagerId: true, status: true, department: true, departments: true },
        });
        req.employee = employee;
        if (employee) {
            const reports = await prisma.employee.findMany({
                where: { reportingManagerId: employee.EMPNO },
                select: { EMPNO: true },
            });
            const scope = new Set(reports.map((r) => r.EMPNO));
            // A manager (head of department) also covers everyone in their own
            // department, not only people who formally report to them.
            if (req.user.role === Role.TEAM_LEADER && employee.department) {
                const mates = await prisma.employee.findMany({
                    where: {
                        deletedAt: null,
                        ...inAnyDepartment(departmentsOf(employee as { department?: string | null; departments?: string[] })),
                        NOT: { EMPNO: employee.EMPNO },
                    },
                    select: { EMPNO: true },
                });
                for (const m of mates) scope.add(m.EMPNO);
            }
            req.directReportEmpnos = scope;
        } else {
            req.directReportEmpnos = new Set();
        }
        next();
    } catch (error) {
        console.error("[RBAC] Failed to load employee context:", error);
        res.status(500).json({ success: false, message: "We couldn't resolve requester context." });
    }
};

type OwnershipOptions = {
    /** Allow the resource owner's reporting manager through too - opt in only
     * for the specific manager-scoped views the spec names (approval queues,
     * team attendance summary), never as a blanket default. */
    allowManagerOfTarget?: boolean;
};

/**
 * Row-level ownership check (HRMS spec Section 3.2):
 *   HR                    -> always allowed
 *   Self                  -> allowed if the resource belongs to the requester
 *   Reporting manager      -> allowed ONLY when allowManagerOfTarget is set
 */
export const canAccessEmployeeResource = (
    req: HrmsRequest,
    targetEmpno: string,
    options: OwnershipOptions = {}
): boolean => {
    const role: Role = req.user?.role ?? Role.EMPLOYEE;
    if (role === Role.HR && isHrDepartmentUser(req)) return true;
    // Senior management (directors, senior managers) can see every employee's data.
    if (role === Role.DIRECTOR || role === Role.MANAGEMENT || role === Role.SENIOR_MANAGER) return true;
    if (req.employee?.EMPNO === targetEmpno) return true;
    if (options.allowManagerOfTarget && req.directReportEmpnos?.has(targetEmpno)) return true;
    return false;
};

export type EmployeeAccessLevel = "FULL" | "BASIC" | "NONE";

/**
 * Like canAccessEmployeeResource, but also tells the caller HOW MUCH they
 * may see - Employee Master grants an Admin-department user full read-only
 * access, while some HRMS views grant a reporting manager
 * only a "basic fields" subset of a direct report's record, never the full
 * row. Controllers use this to decide which fields to project, not just
 * whether to allow the request through.
 */
export const getEmployeeAccessLevel = (
    req: HrmsRequest,
    targetEmpno: string
): EmployeeAccessLevel => {
    const role: Role = req.user?.role ?? Role.EMPLOYEE;
    if (role === Role.HR && isHrDepartmentUser(req)) return "FULL";
    if (isAdminDepartmentUser(req)) return "FULL";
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

/**
 * Row-level guard for Employee Master detail reads.  It deliberately adds
 * Admin to the normal HR/self/manager matrix, but only for this shared
 * read-only resource; do not reuse it for salary, PII, leave, documents, or
 * other HRMS data.
 */
export const requireEmployeeMasterRecordReadAccess = (
    paramName: string,
    options: OwnershipOptions = {}
) => {
    return (req: HrmsRequest, res: Response, next: NextFunction) => {
        const rawParam = req.params[paramName];
        const targetEmpno = Array.isArray(rawParam) ? rawParam[0] : rawParam;
        if (!targetEmpno) {
            return res.status(400).json({ success: false, message: `Missing ${paramName} parameter` });
        }

        if (isHrDepartmentUser(req) || isAdminDepartmentUser(req)) return next();
        if (canAccessEmployeeResource(req, targetEmpno, options)) return next();

        return res.status(403).json({ success: false, message: "You do not have permission to access this resource" });
    };
};
