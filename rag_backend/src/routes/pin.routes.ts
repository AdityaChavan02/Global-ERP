import { Router, Request, Response } from "express";
import crypto from "crypto";
import * as bcrypt from "bcrypt";
import prisma from "../prisma/client";
import { authMiddleware, AuthRequest } from "../middleware/authMiddleware";
import { requireAuth } from "../middleware/rbac";
import { employmentClosed } from "../auth/session";
import { hashPassword } from "../auth/passwords";
import { AuditService } from "../services/audit.service";
import { consumeResetCode } from "../services/accountAccess.service";
import { afterSecretOk } from "../controllers/authController";
import * as pins from "../services/pin.service";

const router = Router();
const auth = [authMiddleware, requireAuth];
const audit = (req: Request, userId: number, action: string) => AuditService.logAction({ userId, action, moduleName: "Authentication", ipAddress: req.ip, userAgent: req.headers["user-agent"] });
const run = (work: (req: any, res: Response) => Promise<unknown>) => (req: Request, res: Response) => {
    work(req, res).catch((e) => { console.error("[pin] failed:", e); res.status(500).json({ message: "Server error" }); });
};

router.get("/pin/status", ...auth, run(async (req: AuthRequest, res) => res.json({ set: await pins.hasPin(req.user!.id) })));

// Setting a PIN needs the current password, so someone at an unlocked screen cannot add their own.
router.post("/pin/set", ...auth, run(async (req: AuthRequest, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user) return res.status(401).json({ message: "Authentication required" });
    if (user.role === "DIRECTOR") return res.status(400).json({ message: "The shared director login cannot use a PIN." });
    const current = typeof req.body?.currentPassword === "string" ? req.body.currentPassword.trim() : "";
    if (!current || !(await bcrypt.compare(current, user.password_hash))) return res.status(400).json({ message: "Enter your current password correctly." });
    const problem = pins.pinProblem(req.body?.pin);
    if (problem) return res.status(400).json({ message: problem });
    const device = await pins.setPin(user.id, req.body.pin);
    await audit(req, user.id, "Set a sign-in PIN");
    return res.json({ success: true, device });
}));

router.delete("/pin", ...auth, run(async (req: AuthRequest, res) => {
    await pins.clearPin(req.user!.id);
    await audit(req, req.user!.id, "Removed the sign-in PIN");
    return res.json({ success: true });
}));

// Already signed in on a new device: let the PIN that exists work here too.
router.post("/pin/this-device", ...auth, run(async (req: AuthRequest, res) => {
    const device = await pins.addDevice(req.user!.id);
    if (device) await audit(req, req.user!.id, "Allowed the PIN on another device");
    return res.json({ success: !!device, device });
}));

router.post("/pin/sign-in", run(async (req, res) => {
    const found = await pins.loginFor(req.body?.identifier);
    const user = found && found.role !== "DIRECTOR" ? found : null;
    const result = await pins.checkPin(user?.id ?? null, req.body?.pin, req.body?.device);
    if (!user || result !== "ok") {
        if (user && result !== "new_device") await audit(req, user.id, "Sign-in refused: wrong PIN");
        if (result === "locked") return res.status(401).json({ code: "PIN_LOCKED", message: "Too many wrong tries. Sign in with your password, or ask HR for a code, then set a new PIN." });
        // The same answer whether the login does not exist or this device is new, so nothing is given away.
        return res.status(401).json({ code: "PIN_REFUSED", message: "That did not work. On a new device, set up the PIN here first." });
    }
    if (await employmentClosed(user.employee_id)) return res.status(403).json({ message: "This login is closed. Please contact HR." });
    return afterSecretOk(req, res, user);
}));

// First time on a device without a password: the one-time code HR gives (or the emailed code) plus a new PIN.
router.post("/pin/with-code", run(async (req, res) => {
    const problem = pins.pinProblem(req.body?.pin);
    if (problem) return res.status(400).json({ message: problem });
    const found = await pins.loginFor(req.body?.identifier);
    const user = found && found.role !== "DIRECTOR" ? await consumeResetCode(found.email, String(req.body?.code ?? "")) : null;
    if (!user) return res.status(400).json({ message: "That code is invalid or has expired." });
    // Someone who never chose a password must not be left with the starting one still working.
    if (user.mustChangePassword) await prisma.user.update({ where: { id: user.id }, data: { password_hash: await hashPassword(crypto.randomBytes(24).toString("base64url")), mustChangePassword: false } });
    const device = await pins.setPin(user.id, req.body.pin);
    await audit(req, user.id, "Set a sign-in PIN with a one-time code");
    return res.json({ success: true, device });
}));

export default router;
