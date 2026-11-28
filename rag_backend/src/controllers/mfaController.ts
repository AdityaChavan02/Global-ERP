import { Request, Response } from "express";
import prisma from "../prisma/client";
import { HrmsRequest } from "../middleware/rbac";
import { AuditService } from "../services/audit.service";
import * as mfa from "../services/mfa.service";
import { finishLogin } from "./authController";

/** Step 1 of setting the second step up: the person proved their password, so show the code to scan. */
export const mfaSetup = async (req: Request, res: Response) => {
    const t = mfa.readSetupToken(req.body?.setupToken);
    if (!t) return res.status(401).json({ message: "That set-up expired. Sign in again." });
    const user = await prisma.user.findUnique({ where: { id: t.userId }, select: { email: true } });
    if (!user) return res.status(401).json({ message: "That set-up expired. Sign in again." });
    if (await mfa.isEnabled(t.userId)) return res.status(409).json({ message: "The second step is already set up. Sign in with your code." });
    const s = await mfa.startSetup(t.userId, user.email);
    return res.json({ success: true, secret: s.secret, qr: s.qr });
};

/** Step 2: the first code proves the app is set up. Recovery codes are shown once; then the person is signed in. */
export const mfaConfirm = async (req: Request, res: Response) => {
    const t = mfa.readSetupToken(req.body?.setupToken);
    if (!t) return res.status(401).json({ message: "That set-up expired. Sign in again." });
    const codes = await mfa.confirmSetup(t.userId, req.body?.code);
    if (!codes) return res.status(400).json({ message: "That code is not right. Check the time on your phone and try again." });
    const user = await prisma.user.findUnique({ where: { id: t.userId } });
    if (!user) return res.status(401).json({ message: "Sign in again." });
    await AuditService.logAction({ userId: user.id, action: "Second sign-in step set up", moduleName: "Authentication", recordId: user.email, ipAddress: req.ip });
    return finishLogin(req, res, user, t.actor, { recoveryCodes: codes });
};

/** Someone who manages access can clear another person's second step (a lost phone). They set it up again at next sign-in. */
export const mfaReset = async (req: HrmsRequest, res: Response) => {
    const empNo = String(req.params.empNo);
    const u = await prisma.user.findFirst({ where: { employee_id: empNo }, select: { id: true } });
    if (!u) return res.status(404).json({ success: false, message: "That person has no login." });
    await mfa.resetFor(u.id);
    await AuditService.logAction({ userId: req.user?.id, action: "Second sign-in step reset", moduleName: "Authentication", targetEmpno: empNo, entityType: "Session", ipAddress: req.ip });
    return res.json({ success: true });
};
