import { Response } from "express";
import { Role } from "@prisma/client";
import prisma from "../prisma/client";
import { HrmsRequest, isHrDepartmentUser } from "../middleware/rbac";
import { getAccessTier } from "../middleware/accessScope";
import { AuditService } from "../services/audit.service";
import { ACCESS_PRESETS, AREAS, AREA_LABEL, cleanGrants, effectiveAreas } from "../utils/areaAccess";

const PROTECTED_ROLES: Role[] = [Role.ADMIN, Role.DIRECTOR, Role.SYSTEM_ADMIN, Role.MANAGEMENT, Role.SENIOR_MANAGER];

const gradeFor = (role: Role): string | null =>
    role === Role.JUNIOR || role === Role.EMPLOYEE ? "Junior" : role === Role.TEAM_LEADER ? "Manager" : role === Role.MANAGEMENT ? "Senior Management" : null;

/** What the signed-in person may see: their level and the areas they hold. Drives the app's menu. */
export const getMyAccess = async (req: HrmsRequest, res: Response) => {
    return res.json({ success: true, tier: getAccessTier(req), areas: await effectiveAreas(req) });
};

export const listPresets = async (_req: HrmsRequest, res: Response) => {
    return res.json({
        success: true,
        data: {
            presets: ACCESS_PRESETS.map((p) => ({ key: p.key, label: p.label, description: p.description })),
            areas: AREAS.map((a) => ({ key: a, label: AREA_LABEL[a] })),
        },
    });
};

function presetKeyOf(role: Role, departmentId: string | null, grants: unknown): string {
    const g = cleanGrants(grants);
    if (role === Role.HR) return "HR_FULL";
    if (role === Role.MANAGEMENT || role === Role.SENIOR_MANAGER) return "SENIOR_MANAGEMENT";
    if (role === Role.TEAM_LEADER) return "DEPARTMENT_HEAD";
    const keys = Object.keys(g).sort().join(",");
    if (keys === "onboarding,recruitment,separation") return "RECRUITMENT_ONBOARDING_SEPARATION";
    return "EMPLOYEE";
}

export const listAccessUsers = async (_req: HrmsRequest, res: Response) => {
    const users = await prisma.user.findMany({ orderBy: { id: "asc" }, select: { id: true, email: true, role: true, department_id: true, employee_id: true, areaAccess: true } });
    const empnos = users.map((u) => u.employee_id);
    const emps = await prisma.employee.findMany({ where: { EMPNO: { in: empnos } }, select: { EMPNO: true, name: true, department: true, designation: true } });
    const byNo = new Map(emps.map((e) => [e.EMPNO, e]));
    return res.json({
        success: true,
        data: users
            .filter((u) => byNo.has(u.employee_id)) // people only; shared system logins are managed elsewhere
            .map((u) => ({
                id: u.id,
                email: u.email,
                empNo: u.employee_id,
                name: byNo.get(u.employee_id)!.name,
                department: byNo.get(u.employee_id)!.department,
                designation: byNo.get(u.employee_id)!.designation,
                preset: presetKeyOf(u.role, u.department_id, u.areaAccess),
                locked: PROTECTED_ROLES.includes(u.role),
            })),
    });
};

export const setAccessPreset = async (req: HrmsRequest, res: Response) => {
    if (!isHrDepartmentUser(req)) return res.status(403).json({ success: false, message: "HR only." });
    const id = Number(req.params.id);
    const preset = ACCESS_PRESETS.find((p) => p.key === req.body?.preset);
    if (!Number.isInteger(id) || !preset) return res.status(400).json({ success: false, message: "Choose an access level from the list." });
    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) return res.status(404).json({ success: false, message: "Login not found." });
    if (PROTECTED_ROLES.includes(user.role)) {
        return res.status(400).json({ success: false, message: "Admin, Director, Senior management and System Admin logins are set by the administrator, not from here." });
    }
    const newRole = preset.role ?? user.role;
    const updated = await prisma.user.update({
        where: { id },
        data: {
            role: newRole,
            department_id: preset.hrDepartment ? "dept-hr" : user.department_id === "dept-hr" ? null : user.department_id,
            areaAccess: preset.grants as object,
            grantsExpireAt: Object.keys(preset.grants).length ? new Date(Date.now() + 90 * 86_400_000) : null,
        },
    });
    const grade = gradeFor(newRole);
    if (grade) await prisma.employee.updateMany({ where: { EMPNO: user.employee_id }, data: { grade } });
    await AuditService.logAction({
        userId: req.user?.id, action: "Changed access level", moduleName: "AccessControl", recordId: String(id),
        targetEmpno: user.employee_id, previousValue: { role: user.role, areaAccess: user.areaAccess }, newValue: { role: updated.role, areaAccess: updated.areaAccess, preset: preset.key },
    });
    return res.json({ success: true, message: `${preset.label} access saved. It applies the next time they sign in.` });
};
