import { Role } from "@prisma/client";
import prisma from "../prisma/client";
import { HrmsRequest, isHrDepartmentUser } from "../middleware/rbac";
import { getAccessTier } from "../middleware/accessScope";
import { PolicyConfigService } from "../services/policyConfig.service";
import { areaLevelFor } from "./areaAccess";

/** Who is calling, in the terms the HR modules care about. Looked up once per request. */
export interface HrWho {
    empno: string;
    name: string;
    department: string | null;
    isHr: boolean;
    canRead: boolean; // holds the module at all (view or edit), or is HR by department
    isDirector: boolean; // the director, senior management or the CEO login
    isFinance: boolean; // the person who confirms payroll
    isHead: boolean; // a department head
}

/**
 * Does this person act as "HR" for one module? What Access & Roles gives them decides: edit access means yes, view-only
 * means no (even in the HR department). A person nothing has been set for keeps the older rule: the HR department.
 */
export async function actsAsHr(req: HrmsRequest, module?: string): Promise<boolean> {
    if (!module) return isHrDepartmentUser(req);
    const level = await areaLevelFor(req, module);
    if (level === "edit") return true;
    if (level === "view") return false;
    return isHrDepartmentUser(req);
}

export async function canReadModule(req: HrmsRequest, module?: string): Promise<boolean> {
    if (!module) return isHrDepartmentUser(req);
    return !!(await areaLevelFor(req, module)) || isHrDepartmentUser(req);
}

export async function hrWho(req: HrmsRequest, module?: string): Promise<HrWho> {
    const empno = req.user?.employee_id ?? req.user?.empno ?? "";
    const emp = empno ? await prisma.employee.findUnique({ where: { EMPNO: empno }, select: { name: true, department: true } }) : null;
    const financeEmp = (await PolicyConfigService.get<string>("payroll.confirmer_empno")) || "EMP006";
    const u = req.user?.id ? await prisma.user.findUnique({ where: { id: req.user.id }, select: { role: true, is_ceo: true } }) : null;
    const senior = getAccessTier(req) === "SENIOR" || u?.is_ceo === true || u?.role === Role.MANAGEMENT || u?.role === ("DIRECTOR" as Role);
    return {
        empno, name: emp?.name?.trim() ?? empno, department: emp?.department ?? null,
        isHr: await actsAsHr(req, module), canRead: await canReadModule(req, module), isDirector: !!senior, isFinance: !!empno && empno === financeEmp,
        isHead: !!u && (u.role === Role.TEAM_LEADER || u.role === Role.SENIOR_MANAGER) && !!emp?.department,
    };
}

export const sameDept = (a: string | null | undefined, b: string | null | undefined) => !!a && !!b && a.toLowerCase() === b.toLowerCase();
export const txt = (v: unknown, max = 1000): string | null => { const t = String(v ?? "").trim().slice(0, max); return t || null; };
export const dayKey = (v: unknown): string | null => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? "")) ? String(v) : null);
export const todayKey = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
export const addDays = (key: string, n: number) => { const d = new Date(`${key}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
