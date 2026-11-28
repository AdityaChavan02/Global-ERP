import { Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth } from "../middleware/rbac";
import { requireArea } from "../utils/areaAccess";
import { rateLimit } from "../middleware/security";
import { mfaSetup, mfaConfirm, mfaReset } from "../controllers/mfaController";

const router = Router();
const tight = rateLimit({ windowMs: 15 * 60_000, max: 20, message: "Too many attempts. Please wait 15 minutes." });
router.post("/mfa/setup", tight, mfaSetup);
router.post("/mfa/confirm", tight, mfaConfirm);
router.post("/mfa/reset/:empNo", authMiddleware, requireAuth, requireArea("access_roles", { needAll: true }), mfaReset);
export default router;
