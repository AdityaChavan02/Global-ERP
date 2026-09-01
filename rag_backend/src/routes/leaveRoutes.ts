import { Router } from "express";
import { Role } from "@prisma/client";
import {
    getMyLeaveBalances,
    getLeaveBalancesForEmployee,
    applyForLeave,
    regularizeLeaveForEmployee,
    decideLeaveApplicationController,
    listMyLeaveApplications,
    listPendingApprovalsForMe,
    listPendingApprovalQueue,
    getOrgLeaveOverviewController,
} from "../controllers/leaveController";
import { requestMyCompOffWork, decideCompOffWorkController, listMyCompOffCredits } from "../controllers/compOffController";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, requireRole, loadEmployeeContext, requireEmployeeOwnership } from "../middleware/rbac";

const router = Router();

const globalMiddlewares = [authMiddleware, requireAuth, loadEmployeeContext];

// Employee self-service (spec 6.3): own balance, own applications, apply.
router.get("/leave/my-balance", ...globalMiddlewares, getMyLeaveBalances);
router.get("/leave/my-applications", ...globalMiddlewares, listMyLeaveApplications);
router.post("/leave/apply", ...globalMiddlewares, applyForLeave);

// Manager/HR approval queue and decision (spec 5.7.6 / 7).
router.get("/leave/pending-approvals", ...globalMiddlewares, listPendingApprovalsForMe);
router.patch("/leave/:id/decide", ...globalMiddlewares, decideLeaveApplicationController);

// Unified approval queue across every entity type the approval engine
// drives (leave applications AND comp-off work requests).
router.get("/approvals/pending", ...globalMiddlewares, listPendingApprovalQueue);

// Comp-off (spec 5.7.4): request permission to work an off-day, decide
// that request (manager/HR), and view my own earned credits.
router.post("/comp-off/request-work", ...globalMiddlewares, requestMyCompOffWork);
router.patch("/comp-off/:id/decide-work", ...globalMiddlewares, decideCompOffWorkController);
router.get("/comp-off/my-credits", ...globalMiddlewares, listMyCompOffCredits);

// HR/Admin only: view any employee's balance, and enter a past-dated
// regularization on their behalf (never available to the employee themself).
router.get("/employee/:empNo/leave-balance", ...globalMiddlewares, requireEmployeeOwnership("empNo", { allowManagerOfTarget: true }), getLeaveBalancesForEmployee);
router.post("/employee/:empNo/leave/regularize", ...globalMiddlewares, requireRole(Role.HR, Role.ADMIN), regularizeLeaveForEmployee);

// HR/Admin only: org-wide leave report (browse/report view, not the
// action-oriented approval queue above).
router.get("/leave/org-overview", ...globalMiddlewares, requireRole(Role.HR, Role.ADMIN), getOrgLeaveOverviewController);

export default router;
