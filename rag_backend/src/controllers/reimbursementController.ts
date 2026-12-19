import { Response } from "express";
import { ReimbursementBillTo, ReimbursementExpenseCategory, ReimbursementStatus } from "@prisma/client";
import { HrmsRequest, isHrDepartmentUser } from "../middleware/rbac";
import { payrollLevelFor } from "../utils/areaAccess";
import {
    listSeniorManagementApprovers,
    submitReimbursement,
    decideReimbursement,
    setReimbursementPdfUrl,
    listMyReimbursements,
    listReimbursementsPendingForApprover,
    listAllReimbursements,
    getReimbursementDetail,
    ReimbursementValidationError,
} from "../services/reimbursement.service";

const isFinanceOrHrOrAdmin = async (req: HrmsRequest) =>
    !!(await payrollLevelFor(req)) ||
    ["MANAGEMENT", "SENIOR_MANAGER", "DIRECTOR"].includes(String(req.user?.role)) ||
    isHrDepartmentUser(req) ||

    req.user?.department_id === "dept-admin" ||
    req.user?.department_id === "dept-finance" ||
    req.user?.department_id === "dept-fin";

export const getApproverPool = async (_req: HrmsRequest, res: Response) => {
    const approvers = await listSeniorManagementApprovers();
    return res.status(200).json({ success: true, data: approvers });
};

export const applyForReimbursement = async (req: HrmsRequest, res: Response) => {
    try {
        if (!req.employee?.EMPNO) {
            return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
        }
        const { billTo, projectId, expenseCategory, description, amount, approverEmpno, files } = req.body as {
            billTo?: string; projectId?: string; expenseCategory?: string; description?: string;
            amount?: number; approverEmpno?: string; files?: { name: string; url: string; kind?: string }[];
        };
        if (!description || amount === undefined) {
            return res.status(400).json({ success: false, message: "Say what it was for and how much." });
        }

        const reimbursement = await submitReimbursement({
            employeeId: req.employee.EMPNO,
            submittedByRole: req.user?.role ?? "JUNIOR",
            billTo: (billTo && billTo in ReimbursementBillTo ? billTo : "OFFICE") as ReimbursementBillTo,
            projectId,

            expenseCategory: (expenseCategory && expenseCategory in ReimbursementExpenseCategory ? expenseCategory : "OTHER") as ReimbursementExpenseCategory,
            description,
            amount: Number(amount),
            approverEmpno: approverEmpno ?? "",
            files: Array.isArray(files) ? files : [],

        });
        return res.status(201).json({ success: true, data: reimbursement });
    } catch (error) {
        if (error instanceof ReimbursementValidationError) {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("Error submitting reimbursement:", error);
        return res.status(500).json({ success: false, message: "Failed to submit reimbursement." });
    }
};

export const decideReimbursementController = async (req: HrmsRequest, res: Response) => {
    try {
        if (!req.employee?.EMPNO) {
            return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
        }
        const { decision, rejectReason } = req.body as { decision?: "APPROVED" | "REJECTED"; rejectReason?: string };
        if (decision !== "APPROVED" && decision !== "REJECTED") {
            return res.status(400).json({ success: false, message: "decision must be APPROVED or REJECTED." });
        }
        const updated = await decideReimbursement({
            reimbursementId: req.params.id as string,
            decidingEmpno: req.employee.EMPNO,
            decision,
            rejectReason,
        });
        return res.status(200).json({ success: true, data: updated });
    } catch (error) {
        if (error instanceof ReimbursementValidationError) {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("Error deciding reimbursement:", error);
        return res.status(500).json({ success: false, message: "Failed to record decision." });
    }
};

export const attachReimbursementPdf = async (req: HrmsRequest, res: Response) => {
    try {
        const { pdfUrl } = req.body as { pdfUrl?: string };
        if (!pdfUrl || typeof pdfUrl !== "string" || !pdfUrl.startsWith("/storage/")) {
            return res.status(400).json({ success: false, message: "pdfUrl is required." });
        }
        // Only the person claiming (or whoever is approving it now) may attach the claim sheet.
        const claim = await getReimbursementDetail(req.params.id as string);
        if (!claim) return res.status(404).json({ success: false, message: "We couldn't find reimbursement. It may have been moved or removed." });
        if (claim.employeeId !== req.employee?.EMPNO && claim.approverEmpno !== req.employee?.EMPNO) {
            return res.status(403).json({ success: false, message: "You do not have access to this reimbursement." });
        }
        const updated = await setReimbursementPdfUrl(req.params.id as string, pdfUrl);
        return res.status(200).json({ success: true, data: updated });
    } catch (error) {
        console.error("Error attaching reimbursement PDF:", error);
        return res.status(500).json({ success: false, message: "We couldn't save the generated PDF just now. Please try again." });
    }
};

export const listMyReimbursementsController = async (req: HrmsRequest, res: Response) => {
    if (!req.employee?.EMPNO) {
        return res.status(200).json({ success: true, data: [] });
    }
    const data = await listMyReimbursements(req.employee.EMPNO);
    return res.status(200).json({ success: true, data });
};

export const listPendingForMeController = async (req: HrmsRequest, res: Response) => {
    if (!req.employee?.EMPNO) {
        return res.status(200).json({ success: true, data: [] });
    }
    const data = await listReimbursementsPendingForApprover(req.employee.EMPNO);
    return res.status(200).json({ success: true, data });
};

// HR/Finance/Admin read-only browse of every reimbursement (F2 spec).
export const listAllReimbursementsController = async (req: HrmsRequest, res: Response) => {
    if (!(await isFinanceOrHrOrAdmin(req))) {
        return res.status(403).json({ success: false, message: "This view is available to HR, Finance, or Admin only." });
    }
    const { status } = req.query as { status?: string };
    const data = await listAllReimbursements(status && status in ReimbursementStatus ? (status as ReimbursementStatus) : undefined);
    return res.status(200).json({ success: true, data });
};

export const getReimbursementDetailController = async (req: HrmsRequest, res: Response) => {
    const detail = await getReimbursementDetail(req.params.id as string);
    if (!detail) {
        return res.status(404).json({ success: false, message: "We couldn't find reimbursement. It may have been moved or removed." });
    }
    const isOwner = detail.employeeId === req.employee?.EMPNO;
    const isApprover = detail.approverEmpno === req.employee?.EMPNO;
    if (!isOwner && !isApprover && !(await isFinanceOrHrOrAdmin(req))) {
        return res.status(403).json({ success: false, message: "You do not have access to this reimbursement." });
    }
    return res.status(200).json({ success: true, data: detail });
};
