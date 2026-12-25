import { Response } from "express";
import { Role } from "@prisma/client";
import prisma, { hiddenEmpnos } from "../prisma/client";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";
import { HrmsRequest } from "../middleware/rbac";
import { AuditService } from "../services/audit.service";
import { MODULES, MODULE_GROUPS, MODULE_KEYS, TEMPLATE_ROLES, DEFAULT_ROLE_TEMPLATES, PACKS, PACK_KEYS, cleanGrantMap, Grants } from "../utils/modules";
import { resolvePerson, clearAccessCache, effectiveModules, effectiveAreas } from "../utils/areaAccess";
import { alertRuleChange, isRulesOwner, mayConfigure } from "../services/rulesOwner";
import { featureOn } from "../services/features.service";
import { getAccessTier } from "../middleware/accessScope";

/**
 * Access & Roles. Whoever holds the Access & Roles module decides, per module, who sees and who edits, by role,
 * by department and by person. Everything changed here is written to the audit log.
 */

const PROTECTED: Role[] = [Role.ADMIN, Role.DIRECTOR, Role.SYSTEM_ADMIN, Role.MANAGEMENT];
const actor = (req: HrmsRequest) => req.user?.email ?? req.user?.employee_id ?? "access administrator";

import { allowedFor as phonePunchAllowed } from "../services/phonePunch.service";

/** How this person signs in: their mobile number when they use one, otherwise their email. */
async function signInIdOf(req: HrmsRequest): Promise<string | null> {
    const id = Number((req.user as { id?: number } | undefined)?.id);
    if (Number.isFinite(id)) {
        const rows = await prisma.$queryRaw<{ mobile: string }[]>`select mobile from login_mobiles where user_id = ${id} limit 1`;
        if (rows[0]?.mobile) return rows[0].mobile;
    }
    return req.user?.email ?? null;
}

export const getMyModules = async (req: HrmsRequest, res: Response) =>
    res.json({
        success: true, loginId: await signInIdOf(req), tier: getAccessTier(req), areas: await effectiveAreas(req), modules: await effectiveModules(req),
        phonePunch: await phonePunchAllowed(String(req.user?.employee_id ?? req.user?.empno ?? "")),
        rulesOwner: await mayConfigure(req),
        superAdmin: await isRulesOwner(req.user?.employee_id ?? req.user?.empno),
        features: { dsi: await featureOn("dsi") },
    });

/** GET /api/access/registry - the modules, the roles a template can be set for, and the departments. */
export const getRegistry = async (_req: HrmsRequest, res: Response) => {
    const depts = await prisma.employee.findMany({ where: { deletedAt: null, department: { not: null } }, select: { department: true }, distinct: ["department"], orderBy: { department: "asc" } });
    return res.json({ success: true, modules: MODULES, groups: MODULE_GROUPS, roles: TEMPLATE_ROLES, packs: PACKS, departments: depts.map((d) => d.department).filter(Boolean) });
};

/** GET /api/access/templates */
export const getTemplates = async (_req: HrmsRequest, res: Response) => {
    const rows = await prisma.accessTemplate.findMany({ where: { organizationId: DEFAULT_ORG_ID } });
    const saved = new Map(rows.map((r) => [`${r.kind}|${r.key}`, cleanGrantMap(r.grants)]));
    const strip = (m: Record<string, unknown>) => Object.fromEntries(Object.entries(m).filter(([, v]) => v !== "none"));
    return res.json({
        success: true,
        roles: TEMPLATE_ROLES.map((r) => ({ key: r.key, label: r.label, customised: saved.has(`ROLE|${r.key}`), grants: strip(saved.get(`ROLE|${r.key}`) ?? DEFAULT_ROLE_TEMPLATES[r.key] ?? {}) })),
        departments: rows.filter((r) => r.kind === "DEPARTMENT").map((r) => ({ key: r.key, grants: strip(cleanGrantMap(r.grants)) })),
    });
};

/** PUT /api/access/templates/:kind/:key  { grants } */
export const saveTemplate = async (req: HrmsRequest, res: Response) => {
    const kind = String(req.params.kind).toUpperCase();
    const key = String(req.params.key);
    if (kind !== "ROLE" && kind !== "DEPARTMENT") return res.status(400).json({ success: false, message: "Choose a role or a department." });
    if (kind === "ROLE" && !TEMPLATE_ROLES.some((r) => r.key === key)) return res.status(400).json({ success: false, message: "Unknown role." });
    const grants = cleanGrantMap(req.body?.grants);
    const clean = Object.fromEntries(Object.entries(grants).filter(([, v]) => v !== "none"));
    const before = await prisma.accessTemplate.findUnique({ where: { organizationId_kind_key: { organizationId: DEFAULT_ORG_ID, kind, key } } });
    await prisma.accessTemplate.upsert({
        where: { organizationId_kind_key: { organizationId: DEFAULT_ORG_ID, kind, key } },
        create: { kind, key, grants: clean as object, updatedBy: actor(req) },
        update: { grants: clean as object, updatedBy: actor(req) },
    });
    clearAccessCache();
    void alertRuleChange(req.user?.employee_id, `changed what the ${kind.toLowerCase()} "${key}" may do (Access & Roles)`);
    await AuditService.logAction({ userId: req.user?.id, action: `Changed ${kind.toLowerCase()} access: ${key}`, moduleName: "AccessControl", recordId: `${kind}:${key}`, previousValue: before?.grants as object, newValue: clean as object }).catch(() => undefined);
    return res.json({ success: true });
};

/** DELETE /api/access/templates/:kind/:key - back to the built-in default (a department template is removed). */
export const resetTemplate = async (req: HrmsRequest, res: Response) => {
    const kind = String(req.params.kind).toUpperCase(), key = String(req.params.key);
    await prisma.accessTemplate.deleteMany({ where: { organizationId: DEFAULT_ORG_ID, kind, key } });
    void alertRuleChange(req.user?.employee_id, `reset the access of the ${kind.toLowerCase()} "${key}" to the default (Access & Roles)`);
    clearAccessCache();
    await AuditService.logAction({ userId: req.user?.id, action: `Reset ${kind.toLowerCase()} access: ${key}`, moduleName: "AccessControl", recordId: `${kind}:${key}` }).catch(() => undefined);
    return res.json({ success: true });
};

/** GET /api/access/users?q= - people with a login, found by name. */
export const searchUsers = async (req: HrmsRequest, res: Response) => {
    const q = String(req.query.q ?? "").trim().toLowerCase();
    // People who have left: their login is closed (renamed @closed.invalid) and their record is EXITED. They are not listed here.
    const users = await prisma.user.findMany({ where: { NOT: { email: { endsWith: "@closed.invalid" } } }, orderBy: { id: "asc" }, select: { id: true, email: true, role: true, department_id: true, employee_id: true, areaAccess: true, accessPacks: true } });
    const emps = await prisma.employee.findMany({ where: { EMPNO: { in: users.map((u) => u.employee_id) }, status: { not: "EXITED" } }, select: { EMPNO: true, name: true, department: true, designation: true } });
    const hiddenList = await hiddenEmpnos();
    // Someone kept out of the employee lists still sees their own login here, so they can set their own access.
    const unlisted = new Set(hiddenList.includes(req.user?.employee_id ?? "") ? [] : hiddenList);
    const by = new Map(emps.filter((e) => !unlisted.has(e.EMPNO)).map((e) => [e.EMPNO, e]));
    const rows = users.filter((u) => by.has(u.employee_id)).map((u) => {
        const e = by.get(u.employee_id)!;
        return { id: u.id, empNo: u.employee_id, name: e.name.trim(), department: e.department, designation: e.designation, role: u.role, packs: u.accessPacks, hrDepartment: u.department_id === "dept-hr", own: Object.keys(cleanGrantMap(u.areaAccess)).length, locked: PROTECTED.includes(u.role) };
    });
    const filtered = q ? rows.filter((r) => `${r.name} ${r.department ?? ""} ${r.designation ?? ""} ${r.empNo}`.toLowerCase().includes(q)) : rows;
    return res.json({ success: true, data: filtered.slice(0, 200) });
};

/** GET /api/access/users/:id - one person: role, their own grants, and what they can actually do and why. */
export const getUserAccess = async (req: HrmsRequest, res: Response) => {
    const id = Number(req.params.id);
    const u = await prisma.user.findUnique({ where: { id }, select: { id: true, email: true, role: true, department_id: true, employee_id: true, areaAccess: true, accessPacks: true } });
    if (!u) return res.status(404).json({ success: false, message: "We couldn't find login. It may have been moved or removed." });
    const e = await prisma.employee.findUnique({ where: { EMPNO: u.employee_id }, select: { name: true, department: true, designation: true } });
    const resolved = await resolvePerson({ id: u.id, role: u.role, department_id: u.department_id, employee_id: u.employee_id });
    const own = cleanGrantMap(u.areaAccess);
    return res.json({
        success: true,
        user: { id: u.id, empNo: u.employee_id, name: e?.name?.trim() ?? u.email, department: e?.department ?? null, designation: e?.designation ?? null, role: u.role, packs: u.accessPacks, hrDepartment: u.department_id === "dept-hr", locked: PROTECTED.includes(u.role) },
        own,
        effective: Object.fromEntries(Object.entries(resolved.grants).map(([k, g]) => [k, { ...g, source: resolved.sources[k] ?? "" }])),
    });
};

/** PUT /api/access/users/:id  { grants?, role?, hrDepartment? } */
export const saveUserAccess = async (req: HrmsRequest, res: Response) => {
    const id = Number(req.params.id);
    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) return res.status(404).json({ success: false, message: "We couldn't find login. It may have been moved or removed." });
    const data: Record<string, unknown> = {};
    if (req.body?.grants !== undefined) {
        const grants = cleanGrantMap(req.body.grants);
        data.areaAccess = grants as object;
        // Extra access lasts 90 days from when it was last saved.
        data.grantsExpireAt = Object.keys(grants).length ? new Date(Date.now() + 90 * 86_400_000) : null;
    }
    if (req.body?.role !== undefined) {
        if (PROTECTED.includes(user.role)) return res.status(400).json({ success: false, message: "The role of an Admin, Director or System Admin login is set by the administrator." });
        const role = String(req.body.role);
        if (!["JUNIOR", "TEAM_LEADER", "SENIOR_MANAGER", "HR"].includes(role)) return res.status(400).json({ success: false, message: "Choose Junior, Manager, Senior manager or HR." });
        data.role = role as Role;
    }
    if (req.body?.packs !== undefined) {
        const packs = [...new Set<string>((Array.isArray(req.body.packs) ? req.body.packs : []).map((x: unknown) => String(x)))].filter((p) => PACK_KEYS.includes(p));
        data.accessPacks = packs;
        if (packs.includes("HR")) data.department_id = "dept-hr";
        else if (user.department_id === "dept-hr") data.department_id = null;
    }
    if (req.body?.hrDepartment !== undefined) data.department_id = req.body.hrDepartment ? "dept-hr" : user.department_id === "dept-hr" ? null : user.department_id;
    if (!Object.keys(data).length) return res.status(400).json({ success: false, message: "Nothing yet to change." });
    const updated = await prisma.user.update({ where: { id }, data: data as never });
    clearAccessCache();
    const who = (await prisma.employee.findUnique({ where: { EMPNO: user.employee_id }, select: { name: true } }))?.name?.trim() ?? user.email;
    void alertRuleChange(req.user?.employee_id, `changed the access of ${who} (Access & Roles)`);
    await AuditService.logAction({ userId: req.user?.id, action: "Changed a person's access", moduleName: "AccessControl", recordId: String(id), targetEmpno: user.employee_id, previousValue: { role: user.role, packs: user.accessPacks, hrDepartment: user.department_id === "dept-hr", grants: user.areaAccess } as object, newValue: { role: updated.role, packs: updated.accessPacks, hrDepartment: updated.department_id === "dept-hr", grants: updated.areaAccess } as object }).catch(() => undefined);
    return res.json({ success: true, message: "Saved. Changes in role or department apply the next time they sign in; module changes apply within seconds." });
};

/** GET /api/access/audit - who changed whose access, newest first. */
export const getAccessAudit = async (_req: HrmsRequest, res: Response) => {
    const rows = await prisma.auditLog.findMany({
        where: { moduleName: "AccessControl", organizationId: DEFAULT_ORG_ID },
        orderBy: { createdAt: "desc" }, take: 100,
        select: { id: true, action: true, employeeName: true, targetEmpno: true, recordId: true, previousValue: true, newValue: true, createdAt: true },
    });
    const empnos = [...new Set(rows.map((r) => r.targetEmpno).filter((x): x is string => !!x))];
    const emps = empnos.length ? await prisma.employee.findMany({ where: { EMPNO: { in: empnos } }, select: { EMPNO: true, name: true } }) : [];
    const names = new Map(emps.map((e) => [e.EMPNO, e.name.trim()]));
    return res.json({ success: true, data: rows.map((r) => ({ ...r, targetName: r.targetEmpno ? names.get(r.targetEmpno) ?? r.targetEmpno : null })) });
};

export const moduleKeys = () => MODULE_KEYS;
export type { Grants };
