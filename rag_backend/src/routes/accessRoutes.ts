import { Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, requireHrDepartment, loadEmployeeContext } from "../middleware/rbac";
import {
    getManagementInsightsController, getManagementDeepController, getRecipientsController, getDepartmentDetailController, getEmployeeDetailController,
    sendNudgeController, actOnIssueController, performanceScoresController, myPerformanceController, saveReviewController, teamReviewsController, reviewHistoryController, allReviewsController, requireSenior, requireHrOrManager, policyChangesController,
} from "../controllers/managementInsightsController";
import { getMyModules, getRegistry, getTemplates, saveTemplate, resetTemplate, searchUsers, getUserAccess, saveUserAccess, getAccessAudit } from "../controllers/accessConfigController";
import { requireArea } from "../utils/areaAccess";
import { rulesOwnerOnly } from "../services/rulesOwner";

// Per-route middleware (see accountAccess.routes.ts for why not router.use()).
const router = Router();
const authed = [authMiddleware, requireAuth, loadEmployeeContext];
const configure = [authMiddleware, requireAuth, requireArea("access_roles"), rulesOwnerOnly];
const senior = [authMiddleware, requireAuth, loadEmployeeContext, requireArea("insights")];
router.get("/access/me", ...authed, getMyModules);
router.get("/access/registry", ...configure, getRegistry);
router.get("/access/templates", ...configure, getTemplates);
router.put("/access/templates/:kind/:key", ...configure, saveTemplate);
router.delete("/access/templates/:kind/:key", ...configure, resetTemplate);
router.get("/access/users", ...configure, searchUsers);
router.get("/access/users/:id", ...configure, getUserAccess);
router.put("/access/users/:id", ...configure, saveUserAccess);
router.get("/access/audit", ...configure, getAccessAudit);


// Senior management only: the numbers, drill-downs, reminders and acting on issues.
router.get("/insights/management", ...senior, getManagementInsightsController);
router.get("/insights/management/deep", ...senior, getManagementDeepController);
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
router.get("/performance/history/:empNo", ...authed, requireHrOrManager, reviewHistoryController);
router.get("/performance/history/:empNo/senior", ...authed, requireSenior, reviewHistoryController);
router.get("/performance/all", ...authed, requireSenior, allReviewsController);

export default router;
