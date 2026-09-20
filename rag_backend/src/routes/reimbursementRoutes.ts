import { Router } from "express";
import {
    getApproverPool,
    applyForReimbursement,
    decideReimbursementController,
    attachReimbursementPdf,
    listMyReimbursementsController,
    listPendingForMeController,
    listAllReimbursementsController,
    getReimbursementDetailController,
} from "../controllers/reimbursementController";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, loadEmployeeContext } from "../middleware/rbac";

const router = Router();

const globalMiddlewares = [authMiddleware, requireAuth, loadEmployeeContext];

// Employee self-service (F2): pick an approver, submit, view own history.
router.get("/reimbursements/approvers", ...globalMiddlewares, getApproverPool);
router.post("/reimbursements", ...globalMiddlewares, applyForReimbursement);
router.get("/reimbursements/my", ...globalMiddlewares, listMyReimbursementsController);

// Approver-only decision (the specific chosen senior-management employee).
router.get("/reimbursements/pending-for-me", ...globalMiddlewares, listPendingForMeController);
router.patch("/reimbursements/:id/decide", ...globalMiddlewares, decideReimbursementController);

// Attach the generated Monthly Expense Sheet PDF once rendered client-side.
router.patch("/reimbursements/:id/pdf", ...globalMiddlewares, attachReimbursementPdf);

// HR/Finance/Admin: read-only browse of every reimbursement.
router.get("/reimbursements/all", ...globalMiddlewares, listAllReimbursementsController);

// Detail: owner, the chosen approver, or HR/Finance/Admin.
router.get("/reimbursements/:id", ...globalMiddlewares, getReimbursementDetailController);

export default router;
