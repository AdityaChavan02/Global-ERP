import { Router } from "express";
import { Role } from "@prisma/client";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, requireRole } from "../middleware/rbac";
import { forceResetHandler, listAccessEventsHandler } from "../controllers/accountAccessController";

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
const guardReadLog = [authMiddleware, requireAuth, requireRole(Role.SYSTEM_ADMIN, Role.HR, Role.ADMIN)];

router.post("/account-access/force-reset/:empno", ...guardSystemAdmin, forceResetHandler);
router.get("/account-access/log", ...guardReadLog, listAccessEventsHandler);

export default router;
