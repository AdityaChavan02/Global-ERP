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

router.use(["/leave", "/approvals", "/comp-off", "/employee"], authMiddleware, requireAuth, loadEmployeeContext);

// Employee self-service (spec 6.3): own balance, own applications, apply.
router.get("/leave/my-balance", getMyLeaveBalances);
router.get("/leave/my-applications", listMyLeaveApplications);
router.post("/leave/apply", applyForLeave);

// Manager/HR approval queue and decision (spec 5.7.6 / 7).
router.get("/leave/pending-approvals", listPendingApprovalsForMe);
router.patch("/leave/:id/decide", decideLeaveApplicationController);

// Unified approval queue across every entity type the approval engine
// drives (leave applications AND comp-off work requests).
router.get("/approvals/pending", listPendingApprovalQueue);

// Comp-off (spec 5.7.4): request permission to work an off-day, decide
// that request (manager/HR), and view my own earned credits.
router.post("/comp-off/request-work", requestMyCompOffWork);
router.patch("/comp-off/:id/decide-work", decideCompOffWorkController);
router.get("/comp-off/my-credits", listMyCompOffCredits);

// HR/Admin only: view any employee's balance, and enter a past-dated
// regularization on their behalf (never available to the employee themself).
router.get("/employee/:empNo/leave-balance", requireEmployeeOwnership("empNo", { allowManagerOfTarget: true }), getLeaveBalancesForEmployee);
router.post("/employee/:empNo/leave/regularize", requireRole(Role.HR, Role.ADMIN), regularizeLeaveForEmployee);

// HR/Admin only: org-wide leave report (browse/report view, not the
// action-oriented approval queue above).
router.get("/leave/org-overview", requireRole(Role.HR, Role.ADMIN), getOrgLeaveOverviewController);

export default router;
