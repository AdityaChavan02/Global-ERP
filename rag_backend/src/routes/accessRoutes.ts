import { Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, requireHrDepartment, loadEmployeeContext } from "../middleware/rbac";
import { getManagementInsightsController } from "../controllers/managementInsightsController";
import { requireArea } from "../utils/areaAccess";
import { getMyAccess, listPresets, listAccessUsers, setAccessPreset } from "../controllers/accessController";

// Per-route middleware (see accountAccess.routes.ts for why not router.use()).
const router = Router();
const authed = [authMiddleware, requireAuth, loadEmployeeContext];
const hr = [authMiddleware, requireAuth, requireHrDepartment];

router.get("/access/me", ...authed, getMyAccess);
router.get("/insights/management", authMiddleware, requireAuth, requireArea("dashboard"), getManagementInsightsController);
router.get("/access/presets", ...hr, listPresets);
router.get("/access/users", ...hr, listAccessUsers);
router.put("/access/users/:id", ...hr, loadEmployeeContext, setAccessPreset);

export default router;
