import { inform, isManagerApplicant } from "./seniorOnly.service";
import { resolveApproverCandidates } from "./approvalWorkflow.service";
import { ApprovalEntityType, ApprovalStage, CompOffCreditStatus } from "@prisma/client";
import prisma from "../prisma/client";
import { PolicyConfigService } from "./policyConfig.service";
import { AuditService } from "./audit.service";
import { createApprovalRequest, decideApprovalStep } from "./approvalWorkflow.service";
import { NotificationService } from "./notification.service";
import { registerQuickDecider } from "./notificationActions";

export class CompOffValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "CompOffValidationError";
    }
}

function isSaturday(d: Date): boolean {
    return d.getDay() === 6;
}

/**
 * Step 1 of comp-off (spec 5.7.4): requesting *prior* permission to work an
 * off-day, before any credit exists. Manager-only single-stage approval -
 * deliberately not the standard two-stage leave flow, since this isn't a
 * leave request at all.
 *
 * Holiday-calendar eligibility (working a gazetted/company holiday, not
 * just a Saturday) is out of scope until the Holiday Calendar exists
 * (HRMS spec 5.13, Phase 6) - Saturday eligibility is fully implemented
 * now and holiday eligibility is a natural, additive extension once that
 * calendar exists, not a stub standing in for it.
 */
export async function requestCompOffWork(employeeId: string, workDate: Date, reason?: string) {
    if (!isSaturday(workDate)) {
        throw new CompOffValidationError("Comp-off work permission can currently only be requested for a Saturday. Holiday-based eligibility will be added once the Holiday Calendar exists.");
    }

    const employee = await prisma.employee.findUnique({ where: { EMPNO: employeeId } });
    if (!employee) {
        throw new CompOffValidationError("Employee not found.");
    }

    const existing = await prisma.compOffCredit.findFirst({
        where: { employeeId, earnedDate: workDate },
    });
    if (existing) {
        throw new CompOffValidationError("A comp-off request already exists for this date.");
    }

    const manager = await isManagerApplicant(employeeId);
    const stage = manager ? ApprovalStage.DIRECTOR : ApprovalStage.MANAGER;
    const result = await prisma.$transaction(async (tx) => {
        const credit = await tx.compOffCredit.create({
            data: { employeeId, earnedDate: workDate, status: CompOffCreditStatus.PENDING_WORK_APPROVAL },
        });
        const approvalRequest = await createApprovalRequest({
            entityType: ApprovalEntityType.COMP_OFF_WORK_REQUEST,
            entityId: credit.id,
            applicantId: employeeId,
            stages: [stage],
        });
        await tx.compOffCredit.update({ where: { id: credit.id }, data: { workApprovalRequestId: approvalRequest.id } });
        return { credit, approvalRequest };
    });

    await AuditService.logAction({
        action: "Requested Comp-Off Work Permission",
        moduleName: "HRMS.CompOff",
        recordId: result.credit.id,
        targetEmpno: employeeId,
        entityType: "CompOffCredit",
        entityId: result.credit.id,
        newValue: { employeeId, workDate, reason },
    });

    if (manager) await inform("attendance", { title: `${employee.name} asked to work on an off day`, body: `${workDate.toISOString().slice(0, 10)}. Senior management decides.`, entityType: "CompOffCredit", entityId: result.credit.id, key: `comp-off-hr-fyi:${result.credit.id}` }, [employeeId]);
    for (const head of (await resolveApproverCandidates(employeeId, stage)).filter((h) => h !== employeeId)) {
        await NotificationService.send({
            recipientEmployeeId: head,
            type: "comp_off_work_pending",
            title: `Comp-off work request from ${employee.name}`,
            body: `${employee.name} is requesting permission to work on ${workDate.toISOString().slice(0, 10)} in exchange for a comp-off day.`,
            relatedEntityType: "CompOffCredit",
            relatedEntityId: result.credit.id,
            severity: "info",
            requiresAction: true,
            dedupeKey: `comp-off-work-pending:${result.credit.id}:${head}`,
        });
    }

    return result.credit;
}

export async function decideCompOffWorkRequest(params: {
    creditId: string;
    decidingEmpno: string;
    decidingRole: "EMPLOYEE" | "HR" | "ADMIN";
    decision: "APPROVED" | "REJECTED";
    reason?: string;
}) {
    const credit = await prisma.compOffCredit.findUnique({ where: { id: params.creditId } });
    if (!credit || !credit.workApprovalRequestId) {
        throw new CompOffValidationError("We couldn't find comp-off work request. It may have been moved or removed.");
    }
    if (credit.status !== CompOffCreditStatus.PENDING_WORK_APPROVAL) {
        throw new CompOffValidationError("This comp-off work request has already been decided.");
    }

    const result = await decideApprovalStep({
        approvalRequestId: credit.workApprovalRequestId,
        decidingEmpno: params.decidingEmpno,
        decidingRole: params.decidingRole as any,
        decision: params.decision,
        reason: params.reason,
        onFullyApproved: async (tx) => {
            const validityMonths = await PolicyConfigService.get<number>("leave.comp_off.validity_months");
            const expiryDate = new Date(credit.earnedDate);
            expiryDate.setMonth(expiryDate.getMonth() + validityMonths);
            await tx.compOffCredit.update({
                where: { id: credit.id },
                data: { status: CompOffCreditStatus.CREDITED, expiryDate },
            });
        },
    });

    if (result.status === "REJECTED") {
        // No dangling PENDING_WORK_APPROVAL row - a rejected request never
        // becomes usable, so remove it rather than leaving an inert state.
        await prisma.compOffCredit.delete({ where: { id: credit.id } });
    }

    return result;
}

export async function listCompOffCredits(employeeId: string) {
    return prisma.compOffCredit.findMany({ where: { employeeId }, orderBy: { earnedDate: "desc" } });
}

// Inline decide from the notification panel (registry in notificationActions.ts).
registerQuickDecider("comp_off_work_pending", async (creditId, ctx) => {
    await decideCompOffWorkRequest({
        creditId,
        decidingEmpno: ctx.empno,
        decidingRole: ctx.role,
        decision: ctx.decision,
        reason: ctx.remark,
    });
});
