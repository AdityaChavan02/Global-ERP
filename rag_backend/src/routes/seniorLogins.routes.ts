import { Router } from "express";
import crypto from "crypto";
import prisma from "../prisma/client";
import { authMiddleware, AuthRequest } from "../middleware/authMiddleware";
import { requireAuth } from "../middleware/rbac";
import { requireArea, clearAccessCache } from "../utils/areaAccess";
import { superAdminOnly as rulesOwnerOnly, isRulesOwner, alertRuleChange } from "../services/rulesOwner";
import { issueResetCode } from "../services/accountAccess.service";
import { hashPassword } from "../auth/passwords";
import { revokeSessions } from "../auth/session";
import { AuditService } from "../services/audit.service";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";

/**
 * Logins for directors and senior management, who have no employee record. One login per person, so that every
 * decision has a name on it. The person never receives a password: they get a one-time code (or "Forgot password")
 * and choose their own. Only the one person who changes the rules can add or close these logins.
 */
const router = Router();
const guard = [authMiddleware, requireAuth, requireArea("access_roles"), rulesOwnerOnly];
const SENIOR = ["DIRECTOR", "MANAGEMENT"];
const unusable = () => hashPassword(`${crypto.randomBytes(24).toString("base64url")}aA1!`);

router.get("/senior-logins", ...guard, async (req: AuthRequest, res) => {
    const users = await prisma.user.findMany({ where: { role: { in: SENIOR as never } }, select: { id: true, username: true, email: true, role: true, employee_id: true }, orderBy: { id: "asc" } });
    res.json({ success: true, canChange: await isRulesOwner(req.user?.employee_id), logins: users.map((u) => ({ id: u.id, name: u.username, email: u.email, role: u.role })) });
});

router.post("/senior-logins", ...guard, async (req: AuthRequest, res) => {
    const name = String(req.body?.name ?? "").trim().slice(0, 80);
    const email = String(req.body?.email ?? "").trim().toLowerCase();
    const role = String(req.body?.role ?? "DIRECTOR");
    if (name.length < 3) return res.status(400).json({ success: false, message: "Enter the person's name." });
    if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)) return res.status(400).json({ success: false, message: "Enter a valid email address." });
    if (!SENIOR.includes(role)) return res.status(400).json({ success: false, message: "Choose Director or Senior management." });
    if (await prisma.user.findFirst({ where: { email } })) return res.status(409).json({ success: false, message: "That email already has a login. Each person needs their own." });

    const employee_id = `MGMT-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
    const user = await prisma.user.create({
        data: { organizationId: DEFAULT_ORG_ID, employee_id, username: name, email, role: role as never, department_id: "dept-admin", is_ceo: role === "DIRECTOR", password_hash: await unusable(), mustChangePassword: false },
    });
    clearAccessCache();
    const code = await issueResetCode(employee_id, String(req.user?.employee_id ?? ""));
    await AuditService.logAction({ userId: req.user?.id, action: "Added a senior management login", moduleName: "AccessControl", recordId: String(user.id), newValue: { name, email, role } });
    void alertRuleChange(req.user?.employee_id, `added a ${role === "DIRECTOR" ? "director" : "senior management"} login for ${name}`);
    return res.status(201).json({ success: true, id: user.id, code });
});

router.post("/senior-logins/:id/code", ...guard, async (req: AuthRequest, res) => {
    const user = await prisma.user.findUnique({ where: { id: Number(req.params.id) } });
    if (!user || !SENIOR.includes(user.role)) return res.status(404).json({ success: false, message: "Login not found." });
    return res.json({ success: true, code: await issueResetCode(user.employee_id, String(req.user?.employee_id ?? "")) });
});

router.post("/senior-logins/:id/close", ...guard, async (req: AuthRequest, res) => {
    const user = await prisma.user.findUnique({ where: { id: Number(req.params.id) } });
    if (!user || !SENIOR.includes(user.role)) return res.status(404).json({ success: false, message: "Login not found." });
    if (user.id === req.user?.id) return res.status(400).json({ success: false, message: "You cannot close your own login." });
    // The record stays (decisions point at it); the address is freed and can no longer be signed in with or reset.
    await prisma.user.update({ where: { id: user.id }, data: { email: `closed-${user.id}@closed.invalid`, role: "JUNIOR", department_id: null, is_ceo: false, password_hash: await unusable() } });
    await revokeSessions(user.id);
    clearAccessCache();
    await AuditService.logAction({ userId: req.user?.id, action: "Closed a senior management login", moduleName: "AccessControl", recordId: String(user.id), previousValue: { name: user.username, email: user.email, role: user.role } });
    void alertRuleChange(req.user?.employee_id, `closed the senior management login of ${user.username}`);
    return res.json({ success: true });
});

export default router;
