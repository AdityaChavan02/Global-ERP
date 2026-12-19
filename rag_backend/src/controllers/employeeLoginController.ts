import { Response } from "express";
import crypto from "crypto";
import prisma from "../prisma/client";
import { AuthRequest } from "../middleware/authMiddleware";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";
import { AuditService } from "../services/audit.service";
import { generateCompanyEmail } from "../utils/companyEmail";
import { resolveDepartmentId } from "../utils/departments";
import { hashPassword } from "../auth/passwords";
import { revokeSessions } from "../auth/session";
import { clearAccessCache } from "../utils/areaAccess";
import { loginNumberOf, syncLoginNumber } from "../utils/loginNumber";
import { clearPin } from "../services/pin.service";

/**
 * Sign-in access for chosen people. Contract workers do not get a login by default; HR can give one to the few
 * who need it (for example to punch from their phone or see their own record). The person signs in with their mobile
 * number and a PIN of their own, exactly like everyone else: nobody is ever handed a password.
 */
const CLOSABLE = ["JUNIOR", "EMPLOYEE"];

export const giveLogin = async (req: AuthRequest, res: Response) => {
    const empNo = String(req.params.empNo);
    const emp = await prisma.employee.findUnique({ where: { EMPNO: empNo }, select: { name: true, department: true, status: true, deletedAt: true, presentMobile: true, companyMobile: true, useCompanyMobile: true } });
    if (!emp || emp.deletedAt) return res.status(404).json({ success: false, message: "Employee not found." });
    if (emp.status === "EXITED") return res.status(400).json({ success: false, message: "This person has left. Mark them active before giving a login." });
    const number = loginNumberOf(emp);
    if (number.length !== 10) return res.status(400).json({ success: false, message: "Add this person's 10-digit mobile number first. They sign in with it." });
    const clash = await prisma.$queryRaw<{ user_id: number }[]>`select user_id from login_mobiles where mobile = ${number}`;
    const existing = await prisma.user.findFirst({ where: { employee_id: empNo, NOT: { email: { endsWith: "@closed.invalid" } } }, select: { id: true } });
    if (existing) return res.status(409).json({ success: false, message: "This person already has a login." });
    if (clash.length) return res.status(409).json({ success: false, message: "That mobile number already signs in as someone else. Use a number of their own." });

    const email = await generateCompanyEmail(emp.name, async (e) => !!(await prisma.user.findUnique({ where: { organizationId_email: { organizationId: DEFAULT_ORG_ID, email: e } } })));
    // A login that was closed earlier is opened again (one row per person), not created a second time.
    const closed = await prisma.user.findFirst({ where: { employee_id: empNo, organizationId: DEFAULT_ORG_ID }, select: { id: true } });
    const fresh = { department_id: resolveDepartmentId(emp.department), username: emp.name, email, password_hash: await hashPassword(`${crypto.randomBytes(24).toString("base64url")}aA1!`), role: "JUNIOR" as never, mustChangePassword: false };
    if (closed) await prisma.user.update({ where: { id: closed.id }, data: fresh });
    else await prisma.user.create({ data: { organizationId: DEFAULT_ORG_ID, employee_id: empNo, ...fresh } });
    const problem = await syncLoginNumber(empNo);
    clearAccessCache();
    await AuditService.logAction({ userId: req.user?.id, action: "Gave login access", moduleName: "AccessControl", recordId: empNo, targetEmpno: empNo, entityType: "Employee", entityId: empNo, newValue: { email, signInNumber: number } });
    return res.status(201).json({ success: true, signInNumber: number, warning: problem, message: `${emp.name} can sign in now with ${number}. The first PIN is the company's starting PIN; they choose their own on first sign-in.` });
};

/** Closes every open login of this person: no sign-in, no PIN, no sessions, no access. The employee record stays. */
export async function closeLoginsOf(empNo: string, exceptUserId?: number): Promise<number> {
    const users = await prisma.user.findMany({ where: { employee_id: empNo, NOT: { email: { endsWith: "@closed.invalid" } } }, select: { id: true } });
    let n = 0;
    for (const u of users) {
        if (u.id === exceptUserId) continue;
        await prisma.user.update({ where: { id: u.id }, data: { email: `closed-${u.id}@closed.invalid`, role: "JUNIOR" as never, department_id: null, is_ceo: false, password_hash: await hashPassword(`${crypto.randomBytes(24).toString("base64url")}aA1!`) } });
        await prisma.$executeRaw`delete from login_mobiles where user_id = ${u.id}`;
        await clearPin(u.id);
        await revokeSessions(u.id);
        n++;
    }
    if (n) clearAccessCache();
    return n;
}

export const removeLogin = async (req: AuthRequest, res: Response) => {
    const empNo = String(req.params.empNo);
    const users = await prisma.user.findMany({ where: { employee_id: empNo, NOT: { email: { endsWith: "@closed.invalid" } } }, select: { id: true, role: true, email: true } });
    if (!users.length) return res.status(404).json({ success: false, message: "This person has no login." });
    if (users.some((u) => !CLOSABLE.includes(String(u.role)))) return res.status(403).json({ success: false, message: "This login holds a special role. Change it in Access & Roles." });
    if (users.some((u) => u.id === req.user?.id)) return res.status(400).json({ success: false, message: "You can't yet close your own login." });
    for (const u of users) {
        await prisma.user.update({ where: { id: u.id }, data: { email: `closed-${u.id}@closed.invalid`, department_id: null, password_hash: await hashPassword(`${crypto.randomBytes(24).toString("base64url")}aA1!`) } });
        await prisma.$executeRaw`delete from login_mobiles where user_id = ${u.id}`;
        await clearPin(u.id);
        await revokeSessions(u.id);
    }
    clearAccessCache();
    await AuditService.logAction({ userId: req.user?.id, action: "Removed login access", moduleName: "AccessControl", recordId: empNo, targetEmpno: empNo, entityType: "Employee", entityId: empNo, previousValue: { emails: users.map((u) => u.email) } });
    return res.json({ success: true, message: "Login access removed. Their record and history stay." });
};

/** Whether this person can sign in, for the edit form. */
export async function loginStateOf(empNo: string): Promise<{ hasLogin: boolean; loginRole: string | null; signInNumber: string | null }> {
    const u = await prisma.user.findFirst({ where: { employee_id: empNo, NOT: { email: { endsWith: "@closed.invalid" } } }, select: { id: true, role: true } });
    if (!u) return { hasLogin: false, loginRole: null, signInNumber: null };
    const m = await prisma.$queryRaw<{ mobile: string }[]>`select mobile from login_mobiles where user_id = ${u.id}`;
    return { hasLogin: true, loginRole: String(u.role), signInNumber: m[0]?.mobile ?? null };
}
