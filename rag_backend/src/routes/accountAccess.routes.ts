import { Router } from "express";
import { Role } from "@prisma/client";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, requireRole } from "../middleware/rbac";
import { forceResetHandler, listAccessEventsHandler } from "../controllers/accountAccessController";
import { requireArea, areaLevelFor } from "../utils/areaAccess";
import { issueResetCode, AccountAccessError } from "../services/accountAccess.service";

// System-Admin credential operations + the HR/System-Admin-visible access
// log. Distinct from the HR-only /employee/:empNo/send-login-details in
// employeeRoutes.ts (a new employee's first password); this router is the
// "something's wrong with an existing login" side.
//
// Middleware applied per-route (not via router.use()): this router is
// mounted at the shared "/api" prefix alongside many others, and an
// unscoped router.use() would run for every request that reaches it
// regardless of path - see policyConfigRoutes.ts for the bug this avoids.
const router = Router();
const guardSystemAdmin = [authMiddleware, requireAuth, requireRole(Role.SYSTEM_ADMIN)];
// Whoever holds Access & Roles may read the log, as may the roles that always could.
const byRole = requireRole(Role.SYSTEM_ADMIN, Role.HR, Role.ADMIN);
const guardReadLog = [authMiddleware, requireAuth, async (req: any, res: any, next: any) => {
  try { return (await areaLevelFor(req, "access_roles")) ? next() : byRole(req, res, next); } catch (e) { next(e); }
}];

router.post("/account-access/force-reset/:empno", ...guardSystemAdmin, forceResetHandler);
// For someone no email can reach: a one-time code to pass on in person. Only someone who manages access.
router.post("/account-access/reset-code/:empno", authMiddleware, requireAuth, requireArea("access_roles", { needAll: true }), async (req: any, res) => {
  try {
    const empno = String(req.params.empno);
    if (empno === req.user?.employee_id) return res.status(403).json({ success: false, message: "Ask someone else to give you a code." });
    return res.json({ success: true, code: await issueResetCode(empno, String(req.user?.employee_id ?? "")) });
  } catch (e: any) {
    if (e instanceof AccountAccessError) return res.status(400).json({ success: false, message: e.message });
    console.error("[account-access] reset code:", e);
    return res.status(500).json({ success: false, message: "Could not make a code." });
  }
});
router.get("/account-access/log", ...guardReadLog, listAccessEventsHandler);

export default router;
