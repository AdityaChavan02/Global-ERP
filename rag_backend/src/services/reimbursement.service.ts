import { ReimbursementBillTo, ReimbursementExpenseCategory, ReimbursementStatus, Role } from "@prisma/client";
import prisma from "../prisma/client";
import { AuditService } from "./audit.service";
import { NotificationService } from "./notification.service";
import { registerQuickDecider } from "./notificationActions";

export class ReimbursementValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "ReimbursementValidationError";
    }
}

/**
 * F2's approval is deliberately NOT the shared ApprovalRequest engine
 * (approvalWorkflow.service.ts): the approver is one specific senior-
 * management employee the applicant picks at submission time, not a
 * role-resolved candidate pool with a MANAGER/HR stage chain. A direct
 * status + approverEmpno on the row is the whole story, matching the
 * schema the spec itself lists.
 */
export async function listSeniorManagementApprovers() {
    const users = await prisma.user.findMany({
        where: { OR: [{ role: { in: [Role.SENIOR_MANAGER, Role.MANAGEMENT] } }, { is_ceo: true }] },
        select: { employee_id: true },
    });
    const empnos = Array.from(new Set(users.map((u) => u.employee_id)));
    if (empnos.length === 0) return [];
    const employees = await prisma.employee.findMany({
        where: { EMPNO: { in: empnos }, status: "ACTIVE" },
        select: { EMPNO: true, name: true, designation: true },
        orderBy: { name: "asc" },
    });
    return employees.map((e) => ({ empNo: e.EMPNO, name: e.name, designation: e.designation }));
}

interface SubmitReimbursementParams {
    employeeId: string;
    submittedByRole: string;
    billTo: ReimbursementBillTo;
    projectId?: string;
    expenseCategory: ReimbursementExpenseCategory;
    description: string;
    amount: number;
    approverEmpno: string;
    files: { name: string; url: string; kind?: string }[];
}

export async function submitReimbursement(params: SubmitReimbursementParams) {
    if (!params.description || !params.description.trim()) {
        throw new ReimbursementValidationError("A description is required.");
    }
    if (!(params.amount > 0)) {
        throw new ReimbursementValidationError("Amount must be greater than zero.");
    }
    if (params.billTo === ReimbursementBillTo.PROJECT && !params.projectId) {
        throw new ReimbursementValidationError("A project is required when billing to a project.");
    }
    if (params.approverEmpno === params.employeeId) {
        throw new ReimbursementValidationError("You cannot choose yourself as the approver.");
    }
    const approverPool = await listSeniorManagementApprovers();
    if (!approverPool.some((a) => a.empNo === params.approverEmpno)) {
        throw new ReimbursementValidationError("The chosen approver is not in the senior-management pool.");
    }

    const reimbursement = await prisma.reimbursement.create({
        data: {
            employeeId: params.employeeId,
            submittedByRole: params.submittedByRole,
            billTo: params.billTo,
            projectId: params.billTo === ReimbursementBillTo.PROJECT ? params.projectId : null,
            expenseCategory: params.expenseCategory,
            description: params.description.trim(),
            amount: params.amount,
            approverEmpno: params.approverEmpno,
            // Submitting the form IS the employee's digital signature (spec
            // F2: "On submit: employee digitally signs (accept)").
            employeeSignedAt: new Date(),
            files: {
                create: params.files.map((f) => ({ name: f.name, url: f.url, kind: f.kind ?? "RECEIPT" })),
            },
        },
        include: { files: true },
    });

    await AuditService.logAction({
        action: "Submitted Reimbursement",
        moduleName: "HRMS.Reimbursement",
        recordId: reimbursement.id,
        targetEmpno: params.employeeId,
        entityType: "Reimbursement",
        entityId: reimbursement.id,
        newValue: { amount: params.amount, billTo: params.billTo, approverEmpno: params.approverEmpno },
    });

    const employee = await prisma.employee.findUnique({ where: { EMPNO: params.employeeId }, select: { name: true } });
    await NotificationService.send({
        recipientEmployeeId: params.approverEmpno,
        type: "reimbursement_pending",
        title: `${employee?.name ?? params.employeeId} submitted a reimbursement for your approval`,
        body: `Amount: Rs. ${params.amount.toLocaleString("en-IN")} - ${params.description.trim().slice(0, 140)}`,
        relatedEntityType: "Reimbursement",
        relatedEntityId: reimbursement.id,
        severity: "info",
        requiresAction: true,
        dedupeKey: `reimbursement-pending:${reimbursement.id}`,
    });

    return reimbursement;
}

interface DecideReimbursementParams {
    reimbursementId: string;
    decidingEmpno: string;
    decision: "APPROVED" | "REJECTED";
    rejectReason?: string;
}

export async function decideReimbursement(params: DecideReimbursementParams) {
    const reimbursement = await prisma.reimbursement.findUnique({ where: { id: params.reimbursementId } });
    if (!reimbursement) {
        throw new ReimbursementValidationError("Reimbursement not found.");
    }
    if (reimbursement.status !== ReimbursementStatus.PENDING_APPROVAL) {
        throw new ReimbursementValidationError("This reimbursement has already been decided.");
    }
    if (reimbursement.approverEmpno !== params.decidingEmpno) {
        throw new ReimbursementValidationError("Only the chosen approver may decide this reimbursement.");
    }
    if (params.decision === "REJECTED" && !params.rejectReason?.trim()) {
        throw new ReimbursementValidationError("A remark is required to reject.");
    }

    const updated = await prisma.reimbursement.update({
        where: { id: params.reimbursementId },
        data: {
            status: params.decision === "APPROVED" ? ReimbursementStatus.APPROVED : ReimbursementStatus.REJECTED,
            // The approver's decision IS their digital signature on approval.
            approverSignedAt: params.decision === "APPROVED" ? new Date() : null,
            rejectReason: params.decision === "REJECTED" ? params.rejectReason!.trim() : null,
            decidedAt: new Date(),
        },
    });

    await AuditService.logAction({
        action: params.decision === "APPROVED" ? "Approved Reimbursement" : "Rejected Reimbursement",
        moduleName: "HRMS.Reimbursement",
        recordId: reimbursement.id,
        targetEmpno: reimbursement.employeeId,
        entityType: "Reimbursement",
        entityId: reimbursement.id,
        previousValue: { status: reimbursement.status },
        newValue: { status: updated.status, rejectReason: updated.rejectReason },
    });

    await NotificationService.send({
        recipientEmployeeId: reimbursement.employeeId,
        type: "reimbursement_decided",
        title: params.decision === "APPROVED" ? "Your reimbursement was approved" : "Your reimbursement was rejected",
        body: params.decision === "APPROVED"
            ? `Rs. ${reimbursement.amount.toLocaleString("en-IN")} approved.`
            : `Reason: ${updated.rejectReason}`,
        relatedEntityType: "Reimbursement",
        relatedEntityId: reimbursement.id,
        severity: params.decision === "APPROVED" ? "info" : "warning",
        requiresAction: false,
        dedupeKey: `reimbursement-decided:${reimbursement.id}`,
    });

    return updated;
}

export async function setReimbursementPdfUrl(reimbursementId: string, pdfUrl: string) {
    return prisma.reimbursement.update({ where: { id: reimbursementId }, data: { pdfUrl } });
}

export async function listMyReimbursements(employeeId: string) {
    return prisma.reimbursement.findMany({
        where: { employeeId },
        include: { files: true },
        orderBy: { createdAt: "desc" },
    });
}

export async function listReimbursementsPendingForApprover(approverEmpno: string) {
    return prisma.reimbursement.findMany({
        where: { approverEmpno, status: ReimbursementStatus.PENDING_APPROVAL },
        include: { files: true, employee: { select: { name: true, department: true } } },
        orderBy: { createdAt: "asc" },
    });
}

/** HR/Finance/Admin read-only browse of every reimbursement (F2 spec). */
export async function listAllReimbursements(status?: ReimbursementStatus) {
    return prisma.reimbursement.findMany({
        where: status ? { status } : undefined,
        include: { files: true, employee: { select: { name: true, department: true } } },
        orderBy: { createdAt: "desc" },
    });
}

export async function getReimbursementDetail(id: string) {
    return prisma.reimbursement.findUnique({
        where: { id },
        include: { files: true, employee: { select: { name: true, designation: true } }, approver: { select: { name: true, designation: true } } },
    });
}

// Inline decide from the notification panel. Approve works in one click;
// a reject still needs a remark, so it is recorded with a standard note
// (the approver can add detail from the full screen if they want to).
registerQuickDecider("reimbursement_pending", async (reimbursementId, ctx) => {
    await decideReimbursement({
        reimbursementId,
        decidingEmpno: ctx.empno,
        decision: ctx.decision,
        rejectReason: ctx.decision === "REJECTED" ? "Rejected from the notification inbox." : undefined,
    });
});
