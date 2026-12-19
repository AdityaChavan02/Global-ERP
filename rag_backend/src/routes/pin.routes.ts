import { Router, Request, Response, NextFunction } from "express";
import prisma from "../prisma/client";
import { authMiddleware, AuthRequest } from "../middleware/authMiddleware";
import { requireAuth } from "../middleware/rbac";
import { employmentClosed, revokeSessions } from "../auth/session";
import { AuditService } from "../services/audit.service";
import { isRulesOwner } from "../services/rulesOwner";
import { afterSecretOk } from "../controllers/authController";
import * as pins from "../services/pin.service";
import { areaLevelFor } from "../utils/areaAccess";
import { consumeResetCode, requestPinReset } from "../services/accountAccess.service";

const router = Router();
const auth = [authMiddleware, requireAuth];
const audit = (req: Request, userId: number, action: string, recordId?: string) => AuditService.logAction({ userId, action, recordId, moduleName: "Authentication", ipAddress: req.ip, userAgent: req.headers["user-agent"] });
const run = (work: (req: any, res: Response) => Promise<unknown>) => (req: Request, res: Response) => {
    work(req, res).catch((e) => { console.error("[pin] failed:", e); res.status(500).json({ message: "Server error" }); });
};
const NOT_RIGHT = "Mobile number or PIN is not right.";

router.post("/pin/sign-in", run(async (req, res) => {
    const user = await pins.userByMobile(req.body?.mobile);
    // The shared director login has no single owner, so it cannot sign in by phone.
    if (!user || user.role === "DIRECTOR") return res.status(401).json({ code: "PIN_REFUSED", message: NOT_RIGHT });
    const result = await pins.checkPin(user, req.body?.pin);
    if (result === "locked") return res.status(401).json({ code: "PIN_LOCKED", message: "Too many not quite right tries. Wait 15 minutes, or ask the administrator to reset your PIN." });
    if (result === "wrong") {
        await audit(req, user.id, "Sign-in refused: wrong PIN");
        return res.status(401).json({ code: "PIN_REFUSED", message: NOT_RIGHT });
    }
    if (await employmentClosed(user.employee_id)) return res.status(403).json({ message: "This login is closed. Please contact HR." });
    if (result === "new") return res.status(200).json({ code: "NEW_PIN_REQUIRED", ticket: pins.newPinTicket(user.id) });
    return afterSecretOk(req, res, user);
}));

// After the starting PIN: choose your own. No session is given here; the person then signs in with the new PIN.
router.post("/pin/new", run(async (req, res) => {
    const userId = pins.readNewPinTicket(req.body?.ticket);
    if (!userId || !(await pins.needsNewPin(userId))) return res.status(400).json({ message: "Start again from the sign-in page." });
    const problem = pins.pinProblem(req.body?.pin);
    if (problem) return res.status(400).json({ message: problem });
    await pins.setPin(userId, req.body.pin);
    await prisma.user.update({ where: { id: userId }, data: { mustChangePassword: false } });
    await revokeSessions(userId);
    await audit(req, userId, "Chose a sign-in PIN");
    return res.json({ success: true });
}));

// Forgot PIN: a code to the registered email. The answer never says whether the number has a login.
router.post("/pin/forgot", run(async (req, res) => {
    const user = await pins.userByMobile(req.body?.mobile);
    if (user && user.role !== "DIRECTOR" && !(await employmentClosed(user.employee_id))) {
        await requestPinReset(user);
        await audit(req, user.id, "Asked for a PIN reset code");
    }
    return res.json({ success: true, message: "If this number has a login, a code has gone to its registered email and HR has been told. No email? Ask HR." });
}));

router.post("/pin/forgot/reset", run(async (req, res) => {
    const problem = pins.pinProblem(req.body?.pin);
    if (problem) return res.status(400).json({ message: problem });
    const user = await pins.userByMobile(req.body?.mobile);
    const match = user && user.role !== "DIRECTOR" && !(await employmentClosed(user.employee_id)) ? await consumeResetCode(user.email, String(req.body?.code ?? "")) : null;
    if (!user || !match) return res.status(400).json({ message: "That code is not right or has expired." });
    await pins.setPin(user.id, req.body.pin);
    await prisma.user.update({ where: { id: user.id }, data: { mustChangePassword: false } });
    await audit(req, user.id, "Set a new PIN with an emailed code");
    return res.json({ success: true });
}));

// Signed in: change your PIN.
router.post("/pin/change", ...auth, run(async (req: AuthRequest, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user) return res.status(401).json({ message: "Authentication required" });
    if ((await pins.checkPin(user, req.body?.currentPin)) !== "ok") return res.status(400).json({ message: "Enter your current PIN correctly." });
    const problem = pins.pinProblem(req.body?.pin);
    if (problem) return res.status(400).json({ message: problem });
    await pins.setPin(user.id, req.body.pin);
    await audit(req, user.id, "Changed the sign-in PIN");
    return res.json({ success: true });
}));

// PIN resets and the list of sign-in numbers (read only; the number comes from Employee Master) decide who can get into an account: administrators and the rules owner only.
const manager = (req: AuthRequest, res: Response, next: NextFunction) => {
    (async () => {
        if (req.user?.role === "ADMIN" || (await isRulesOwner(req.user?.employee_id)) || (await areaLevelFor(req as never, "access_roles")) === "edit") return next();
        return res.status(403).json({ message: "Manage sign-in numbers is done by the administrator. Please ask them if you need a hand." });
    })().catch(next);
};
const managing = [...auth, manager];

router.get("/pin/numbers", ...managing, run(async (_req, res) => {
    const users = await prisma.user.findMany({ where: { NOT: { email: { endsWith: "@closed.invalid" } } }, select: { id: true, username: true, employee_id: true, role: true } });
    const mobiles = new Map((await prisma.$queryRaw<{ user_id: number; mobile: string }[]>`select user_id, mobile from login_mobiles`).map((r) => [r.user_id, r.mobile]));
    const state = new Map((await prisma.$queryRaw<{ user_id: number; must_change: boolean }[]>`select user_id, must_change from user_pins`).map((r) => [r.user_id, r.must_change]));
    const names = new Map((await prisma.employee.findMany({ where: { EMPNO: { in: users.map((u) => u.employee_id) } }, select: { EMPNO: true, name: true } })).map((e) => [e.EMPNO, e.name]));
    const logins = users.map((u) => ({ id: u.id, name: names.get(u.employee_id) ?? u.username, employeeNo: u.employee_id, mobile: mobiles.get(u.id) ?? "", pinSet: state.get(u.id) === false, startingPin: state.has(u.id) ? undefined : (process.env.PIN_START || "112026") }));
    return res.json({ logins: logins.sort((a, b) => a.name.localeCompare(b.name)) });
}));

router.post("/pin/reset/:userId", ...managing, run(async (req: AuthRequest, res) => {
    const user = await prisma.user.findUnique({ where: { id: Number(req.params.userId) } });
    if (!user) return res.status(404).json({ message: "Login not found." });
    // Someone who only holds Access and Roles cannot take over an administrator's or director's login.
    if ((user.role === "ADMIN" || user.role === "DIRECTOR") && req.user?.role !== "ADMIN" && !(await isRulesOwner(req.user?.employee_id))) return res.status(403).json({ message: "Only the administrator can reset this PIN." });
    await revokeSessions(user.id);
    await audit(req, req.user!.id!, "Reset a sign-in PIN", String(user.id));
    if (pins.sensitive(user)) return res.json({ success: true, startingPin: await pins.giveStartingPin(user.id) });
    await pins.clearPin(user.id);
    return res.json({ success: true });
}));

export default router;
