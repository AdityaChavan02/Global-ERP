import { requireArea } from "../utils/areaAccess";
import { rulesOwnerOnly } from "../services/rulesOwner";
import { Router } from "express";
import { listPolicyConfig, updatePolicyConfig, updatePolicyConfigBatch, getMailStatusController } from "../controllers/policyConfigController";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, requireHrDepartment } from "../middleware/rbac";

const router = Router();

// Admin "Policy Configuration" screen (HRMS spec Section 2): every leave
// accrual rate, attendance threshold, notice-period figure, and
// notification lead time is editable here without a code deploy.
// Scoped to "/policy-config" specifically (not a bare router.use) because
// this router is mounted at the shared "/api" prefix alongside many others
// (see app.ts) - an unscoped router.use() here would run for every request
// that reaches this router regardless of path, including ones meant for
// routers mounted later (e.g. leave, notifications), 403-ing non-HR
// users out of completely unrelated endpoints.
router.use("/policy-config", authMiddleware, requireAuth, requireArea("policies"), rulesOwnerOnly);

router.get("/policy-config", listPolicyConfig);
router.get("/policy-config/mail-status", getMailStatusController);
router.put("/policy-config", updatePolicyConfigBatch);
router.put("/policy-config/:key", updatePolicyConfig);

export default router;
