import { askSeniors, isDirectorEmpno, isManagerApplicant, SeniorOnlyError } from "./seniorOnly.service";
import { ReimbursementBillTo, ReimbursementExpenseCategory, ReimbursementStatus, Role } from "@prisma/client";
import prisma from "../prisma/client";
import { AuditService } from "./audit.service";
import { NotificationService } from "./notification.service";
import { registerQuickDecider } from "./notificationActions";
import { ApprovalStage } from "@prisma/client";
import { resolveApproverCandidates } from "./approvalWorkflow.service";
import { PolicyConfigService } from "./policyConfig.service";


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
        select: { employee_id: true, username: true },
    });
    const empnos = Array.from(new Set(users.map((u) => u.employee_id)));
    if (empnos.length === 0) return [];
    const employees = await prisma.employee.findMany({
        where: { EMPNO: { in: empnos } },
        select: { EMPNO: true, name: true, designation: true, status: true },
    });
    const by = new Map(employees.map((e) => [e.EMPNO, e]));
    // Directors and management often have no employee record; they approve all the same.
    return users
        .filter((u) => u.employee_id && (by.get(u.employee_id)?.status ?? "ACTIVE") === "ACTIVE")
        .map((u) => ({ empNo: u.employee_id, name: by.get(u.employee_id)?.name ?? u.username, designation: by.get(u.employee_id)?.designation ?? "Senior management" }))
        .sort((a, b) => a.name.localeCompare(b.name));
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

/** The finance person who gives the final approval (the same one who confirms payroll). */
export async function financeEmpno(): Promise<string> {
    return (await PolicyConfigService.get<string>("payroll.confirmer_empno")) || "EMP006";
}

/** Who decides first: the person's department head; if there is none, Finance; if that is the claimant, senior management. */
async function firstApprover(employeeId: string): Promise<string | null> {
    const finance = await financeEmpno();
    // A manager's own claim is decided by senior management as a group (no single approver); Finance is told and pays it.
    if (await isManagerApplicant(employeeId)) return null;
    const heads = (await resolveApproverCandidates(employeeId, ApprovalStage.MANAGER)).filter((e) => e !== employeeId);
    if (heads.length) return heads[0];
    if (finance !== employeeId) return finance;
    const senior = (await listSeniorManagementApprovers()).find((a) => a.empNo !== employeeId);
    if (!senior) throw new ReimbursementValidationError("There is nobody to approve this claim. Please tell HR.");
    return senior.empNo;
}

export async function submitReimbursement(params: SubmitReimbursementParams) {

    if (!params.description || !params.description.trim()) {
        throw new ReimbursementValidationError("Please add a description.");
    }
    if (!(params.amount > 0 && params.amount <= 10_000_000)) {
        throw new ReimbursementValidationError("Amount needs to be greater than zero.");
    }
    if (params.billTo === ReimbursementBillTo.PROJECT && !params.projectId) {
        throw new ReimbursementValidationError("A project is needed when billing to a project.");
    }
    // The route is fixed, not chosen: department head first, then Finance.
    const finance = await financeEmpno();
    const approverEmpno = await firstApprover(params.employeeId);


    const reimbursement = await prisma.reimbursement.create({
        data: {
            employeeId: params.employeeId,
            submittedByRole: params.submittedByRole,
            billTo: params.billTo,
            projectId: params.billTo === ReimbursementBillTo.PROJECT ? params.projectId : null,
            expenseCategory: params.expenseCategory,
            description: params.description.trim(),
            amount: params.amount,
            approverEmpno,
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
        newValue: { amount: params.amount, billTo: params.billTo, approverEmpno },

    });

    const employee = await prisma.employee.findUnique({ where: { EMPNO: params.employeeId }, select: { name: true } });
    // Finance hears about it at the same time, and acts once the department head has approved.
    if (finance !== approverEmpno && finance !== params.employeeId) {
        await NotificationService.send({
            recipientEmployeeId: finance,
            type: "reimbursement_progress",
            title: `${employee?.name ?? params.employeeId} submitted a reimbursement`,
            body: `Rs. ${params.amount.toLocaleString("en-IN")}. ${(await isManagerApplicant(params.employeeId)) ? "Senior management decides it." : "It comes to you after the department head approves it."}`,
            relatedEntityType: "Reimbursement",
            relatedEntityId: reimbursement.id,
            severity: "info",
            requiresAction: false,
            dedupeKey: `reimbursement-heads-up:${reimbursement.id}`,
        }).catch(() => undefined);
    }

    if (approverEmpno === null) {
        await askSeniors({ type: "reimbursement_pending", title: `${employee?.name ?? params.employeeId} submitted a reimbursement for your approval`, body: `Amount: Rs. ${params.amount.toLocaleString("en-IN")} - ${params.description.trim().slice(0, 140)}`, entityType: "Reimbursement", entityId: reimbursement.id, key: `reimbursement-pending:${reimbursement.id}` }, params.employeeId);
    } else await NotificationService.send({
        recipientEmployeeId: approverEmpno,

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
    const senior = reimbursement.approverEmpno === null;
    if (senior ? !(await isDirectorEmpno(params.decidingEmpno)) : reimbursement.approverEmpno !== params.decidingEmpno) {
        throw new ReimbursementValidationError(senior ? new SeniorOnlyError().message : "Only the chosen approver may decide this reimbursement.");
    }
    if (params.decision === "REJECTED" && !params.rejectReason?.trim()) {
        throw new ReimbursementValidationError("A remark is required to reject.");
    }

    // A department head's approval passes the claim on to Finance; only Finance (or whoever stands last) completes it.
    const finance = await financeEmpno();
    if (params.decision === "APPROVED" && !senior && params.decidingEmpno !== finance && reimbursement.employeeId !== finance) {
        // Only while it is still waiting for this person, so two quick clicks cannot both act.
        const passed = await prisma.reimbursement.update({ where: { id: reimbursement.id, status: ReimbursementStatus.PENDING_APPROVAL, approverEmpno: params.decidingEmpno }, data: { approverEmpno: finance } });
        await AuditService.logAction({
            action: "Department head approved reimbursement", moduleName: "HRMS.Reimbursement", recordId: reimbursement.id,
            targetEmpno: reimbursement.employeeId, entityType: "Reimbursement", entityId: reimbursement.id,
            newValue: { approvedBy: params.decidingEmpno, nowWith: finance },
        });
        const who = await prisma.employee.findUnique({ where: { EMPNO: reimbursement.employeeId }, select: { name: true } });
        await NotificationService.send({
            recipientEmployeeId: finance, type: "reimbursement_pending",
            title: `Reimbursement waiting for Finance: ${who?.name ?? reimbursement.employeeId}`,
            body: `Rs. ${reimbursement.amount.toLocaleString("en-IN")}. The department head has approved it.`,
            relatedEntityType: "Reimbursement", relatedEntityId: reimbursement.id, severity: "info", requiresAction: true,
            dedupeKey: `reimbursement-finance:${reimbursement.id}`,
        });
        await NotificationService.send({
            recipientEmployeeId: reimbursement.employeeId, type: "reimbursement_progress",
            title: "Your reimbursement is with Finance", body: "Your department head approved it.",
            relatedEntityType: "Reimbursement", relatedEntityId: reimbursement.id, severity: "info", requiresAction: false,
            dedupeKey: `reimbursement-with-finance:${reimbursement.id}`,
        }).catch(() => undefined);
        return passed;
    }

    const updated = await prisma.reimbursement.update({
        where: { id: params.reimbursementId, status: ReimbursementStatus.PENDING_APPROVAL, approverEmpno: reimbursement.approverEmpno },
        data: {
            status: params.decision === "APPROVED"
 ? ReimbursementStatus.APPROVED : ReimbursementStatus.REJECTED,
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
        title: params.decision === "APPROVED" ? "Your reimbursement was approved" : "Your reimbursement wasn't approved.",
        body: params.decision === "APPROVED"
            ? `Rs. ${reimbursement.amount.toLocaleString("en-IN")} approved.`
            : `Reason: ${updated.rejectReason}`,
        relatedEntityType: "Reimbursement",
        relatedEntityId: reimbursement.id,
        severity: params.decision === "APPROVED" ? "info" : "warning",
        requiresAction: false,
        dedupeKey: `reimbursement-decided:${reimbursement.id}`,
    });
    if (senior && finance !== reimbursement.employeeId) {
        await NotificationService.send({
            recipientEmployeeId: finance, type: "approval_update", title: `Senior management ${params.decision.toLowerCase()} a manager's claim`,
            body: `Rs. ${reimbursement.amount.toLocaleString("en-IN")}.`, relatedEntityType: "Reimbursement", relatedEntityId: reimbursement.id, severity: "info", requiresAction: false,
            dedupeKey: `reimbursement-finance-done:${reimbursement.id}`,
        }).catch(() => undefined);
    }

    return updated;
}

export async function setReimbursementPdfUrl(reimbursementId: string, pdfUrl: string) {
    return prisma.reimbursement.update({ where: { id: reimbursementId }, data: { pdfUrl } });
}

export async function listMyReimbursements(employeeId: string) {
    return prisma.reimbursement.findMany({
        where: { employeeId },
        include: { files: true, employee: { select: { name: true, department: true } }, approver: { select: { name: true, designation: true } } },
        orderBy: { createdAt: "desc" },
    });
}

export async function listReimbursementsPendingForApprover(approverEmpno: string) {
    return prisma.reimbursement.findMany({
        where: { approverEmpno, status: ReimbursementStatus.PENDING_APPROVAL },
        include: { files: true, employee: { select: { name: true, department: true } }, approver: { select: { name: true, designation: true } } },
        orderBy: { createdAt: "asc" },
    });
}

/** HR/Finance/Admin read-only browse of every reimbursement (F2 spec). */
export async function listAllReimbursements(status?: ReimbursementStatus) {
    return prisma.reimbursement.findMany({
        where: status ? { status } : undefined,
        include: { files: true, employee: { select: { name: true, department: true } }, approver: { select: { name: true, designation: true } } },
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
        rejectReason: ctx.decision === "REJECTED" ? "Not approved from the notification inbox." : undefined,
    });
});
