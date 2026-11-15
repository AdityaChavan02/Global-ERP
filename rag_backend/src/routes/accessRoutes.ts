import { Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, requireHrDepartment, loadEmployeeContext } from "../middleware/rbac";
import {
    getManagementInsightsController, getRecipientsController, getDepartmentDetailController, getEmployeeDetailController,
    sendNudgeController, actOnIssueController, performanceScoresController, myPerformanceController, saveReviewController, teamReviewsController, requireSenior, requireHrOrManager, policyChangesController,
} from "../controllers/managementInsightsController";
import { getMyAccess, listPresets, listAccessUsers, setAccessPreset } from "../controllers/accessController";

// Per-route middleware (see accountAccess.routes.ts for why not router.use()).
const router = Router();
const authed = [authMiddleware, requireAuth, loadEmployeeContext];
const hr = [authMiddleware, requireAuth, requireHrDepartment];
const senior = [authMiddleware, requireAuth, loadEmployeeContext, requireSenior];

router.get("/access/me", ...authed, getMyAccess);
router.get("/access/presets", ...hr, listPresets);
router.get("/access/users", ...hr, listAccessUsers);
router.put("/access/users/:id", ...hr, loadEmployeeContext, setAccessPreset);

// Senior management only: the numbers, drill-downs, reminders and acting on issues.
router.get("/insights/management", ...senior, getManagementInsightsController);
router.get("/insights/recipients", ...senior, getRecipientsController);
router.get("/insights/policy-changes", ...senior, policyChangesController);
router.get("/insights/performance", ...senior, performanceScoresController);
router.get("/insights/department/:name", ...senior, getDepartmentDetailController);
router.get("/insights/employee/:empNo", ...senior, getEmployeeDetailController);
router.post("/insights/nudge", ...senior, sendNudgeController);
router.patch("/insights/issues/:id", ...senior, actOnIssueController);

// Monthly reviews: written by department heads (and HR) for the people they oversee.
router.get("/performance/team", ...authed, requireHrOrManager, teamReviewsController);
router.get("/performance/my", ...authed, myPerformanceController);
router.post("/performance/reviews", ...authed, requireHrOrManager, saveReviewController);

export default router;
