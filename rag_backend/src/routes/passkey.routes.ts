import { Router, Request, Response } from "express";
import prisma from "../prisma/client";
import { authMiddleware, AuthRequest } from "../middleware/authMiddleware";
import { requireAuth } from "../middleware/rbac";
import * as mfa from "../services/mfa.service";
import * as passkey from "../services/passkey.service";
import { finishLogin } from "../controllers/authController";
import { AuditService } from "../services/audit.service";
import { employmentClosed } from "../auth/session";

/** The passkey half of signing in. The first three carry the short-lived proof that the password was right. */
const router = Router();

async function start(req: Request, res: Response) {
    const t = mfa.readSetupToken(req.body?.ticket);
    const site = passkey.siteOf(req.get("origin"));
    const user = t ? await prisma.user.findUnique({ where: { id: t.userId } }) : null;
    if (!t || !user) { res.status(401).json({ message: "That took too long. Sign in again." }); return null; }
    if (!site) { res.status(400).json({ message: "Open the app at its own address to use a passkey." }); return null; }
    return { t, user, site };
}

// First passkey for someone who has no second step yet.
router.post("/passkey/setup-options", async (req, res) => {
    const s = await start(req, res);
    if (!s) return;
    if ((await passkey.hasPasskey(s.user.id)) || (await mfa.isEnabled(s.user.id))) return res.status(409).json({ message: "A second step is already set up." });
    return res.json({ success: true, options: await passkey.registrationOptions(s.user, s.site) });
});
router.post("/passkey/setup", async (req, res) => {
    const s = await start(req, res);
    if (!s) return;
    if ((await passkey.hasPasskey(s.user.id)) || (await mfa.isEnabled(s.user.id))) return res.status(409).json({ message: "A second step is already set up." });
    if (!(await passkey.register(s.user.id, req.body?.response, s.site))) return res.status(400).json({ message: "The passkey was not accepted. Try again." });
    const recoveryCodes = await mfa.newRecoveryCodes(s.user.id);
    await AuditService.logAction({ userId: s.user.id, action: "Passkey set up", moduleName: "Authentication", recordId: s.user.email, ipAddress: req.ip });
    return finishLogin(req, res, s.user, s.t.actor, { recoveryCodes });
});

// The passkey is optional (owner's decision, 2026-11-30): the person may skip and is signed in. Only the offer to set one
// up can be skipped; an account that already has a passkey still asks for it.
router.post("/passkey/skip", async (req, res) => {
    const t = mfa.readSetupToken(req.body?.setupToken);
    const user = t ? await prisma.user.findUnique({ where: { id: t.userId } }) : null;
    if (!t || !user) return res.status(401).json({ message: "That took too long. Sign in again." });
    if ((await passkey.hasPasskey(user.id)) || (await mfa.isEnabled(user.id))) return res.status(409).json({ message: "A second step is already set up." });
    if (await employmentClosed(user.employee_id)) return res.status(403).json({ message: "This login is closed. Please contact HR." });
    await AuditService.logAction({ userId: user.id, action: "Skipped passkey set-up", moduleName: "Authentication", recordId: user.email, ipAddress: req.ip, userAgent: req.headers["user-agent"] });
    return finishLogin(req, res, user, t.actor);
});

router.post("/passkey/sign-in", async (req, res) => {
    const s = await start(req, res);
    if (!s) return;
    if (!(await passkey.signIn(s.user.id, req.body?.response, s.site))) {
        await AuditService.logAction({ userId: s.user.id, action: "Sign-in refused: passkey not accepted", moduleName: "Authentication", recordId: s.user.email, ipAddress: req.ip, userAgent: req.headers["user-agent"] });
        return res.status(401).json({ message: "The passkey was not accepted. Try again." });
    }
    return finishLogin(req, res, s.user, s.t.actor);
});

// Signed in already: add this device as well.
router.post("/passkey/add-options", authMiddleware, requireAuth, async (req: AuthRequest, res) => {
    const site = passkey.siteOf(req.get("origin"));
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!site || !user) return res.status(400).json({ message: "Open the app at its own address to use a passkey." });
    return res.json({ success: true, options: await passkey.registrationOptions(user, site) });
});
router.post("/passkey/add", authMiddleware, requireAuth, async (req: AuthRequest, res) => {
    const site = passkey.siteOf(req.get("origin"));
    if (!site || !(await passkey.register(req.user!.id, req.body?.response, site))) return res.status(400).json({ message: "The passkey was not accepted. Try again." });
    await AuditService.logAction({ userId: req.user!.id, action: "Passkey added on another device", moduleName: "Authentication", ipAddress: req.ip });
    return res.json({ success: true });
});

export default router;
