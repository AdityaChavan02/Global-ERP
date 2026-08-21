import { Router } from "express";
import { Role } from "@prisma/client";
import { listPolicyConfig, updatePolicyConfig } from "../controllers/policyConfigController";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, requireRole } from "../middleware/rbac";

const router = Router();

// Admin "Policy Configuration" screen (HRMS spec Section 2): every leave
// accrual rate, attendance threshold, notice-period figure, and
// notification lead time is editable here without a code deploy.
router.use(authMiddleware, requireAuth, requireRole(Role.HR, Role.ADMIN));

router.get("/policy-config", listPolicyConfig);
router.put("/policy-config/:key", updatePolicyConfig);

export default router;
