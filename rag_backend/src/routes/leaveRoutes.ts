import { Router } from "express";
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
    getAllLeaveApplications,
    remindApprover,
} from "../controllers/leaveController";
import { requestMyCompOffWork, decideCompOffWorkController, listMyCompOffCredits } from "../controllers/compOffController";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, requireHrDepartment, loadEmployeeContext, requireEmployeeOwnership } from "../middleware/rbac";
import { requireArea } from "../utils/areaAccess";
import { getLeaveSheetController } from "../controllers/arrearsController";

const router = Router();

const globalMiddlewares = [authMiddleware, requireAuth, loadEmployeeContext];

// Employee self-service (spec 6.3): own balance, own applications, apply.
router.get("/leave/my-balance", ...globalMiddlewares, getMyLeaveBalances);
router.get("/leave/my-applications", ...globalMiddlewares, listMyLeaveApplications);
router.post("/leave/apply", ...globalMiddlewares, applyForLeave);
// F3.4: nudge the current-stage approver about a pending application.
router.post("/leave/:id/remind", ...globalMiddlewares, remindApprover);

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

// HR only: view any employee's balance, and enter a past-dated
// regularization on their behalf (never available to the employee themself).
router.get("/employee/:empNo/leave-balance", ...globalMiddlewares, requireEmployeeOwnership("empNo", { allowManagerOfTarget: true }), getLeaveBalancesForEmployee);
router.post("/employee/:empNo/leave/regularize", ...globalMiddlewares, requireHrDepartment, regularizeLeaveForEmployee);

// HR only: org-wide leave report (browse/report view, not the
// action-oriented approval queue above).
router.get("/leave/org-overview", ...globalMiddlewares, requireHrDepartment, getOrgLeaveOverviewController);
// HR leave sheet: generated and utilised by month, previous year, balance.
router.get("/leave/sheet", ...globalMiddlewares, requireArea("leave"), getLeaveSheetController);
// HR only: every leave application org-wide, for the searchable/filterable
// Applications table (F4).
router.get("/leave/all-applications", ...globalMiddlewares, requireHrDepartment, getAllLeaveApplications);

export default router;
