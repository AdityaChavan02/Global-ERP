import { GrievanceStatus, Role } from "@prisma/client";
import prisma from "../prisma/client";
import { PolicyConfigService } from "./policyConfig.service";
import { AuditService } from "./audit.service";
import { NotificationService } from "./notification.service";
import { usersHolding } from "../utils/areaAccess";
import { ApprovalStage } from "@prisma/client";
import { resolveApproverCandidates } from "./approvalWorkflow.service";


export class GrievanceValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "GrievanceValidationError";
    }
}

const VALID_TRANSITIONS: Record<GrievanceStatus, GrievanceStatus[]> = {
    OPEN: ["ASSIGNED", "IN_PROGRESS", "RESOLVED", "CLOSED"],
    ASSIGNED: ["IN_PROGRESS", "RESOLVED", "CLOSED"],
    IN_PROGRESS: ["RESOLVED", "CLOSED"],
    RESOLVED: ["CLOSED", "IN_PROGRESS"],
    CLOSED: [],
};

/** F7: the assignee works the issue, but only HR makes it final - closing
 * (or reopening a RESOLVED one) stays HR's call, matching "status flows
 * back to HR" once the assignee marks their part complete. */
const ASSIGNEE_ALLOWED_TRANSITIONS: GrievanceStatus[] = ["IN_PROGRESS", "RESOLVED"];

export async function submitGrievance(params: {
    employeeId: string;
    subject: string;
    description: string;
    category?: string | null;
    attachmentUrls?: string[];
    anonymous?: boolean;
}) {

    const employee = await prisma.employee.findUnique({ where: { EMPNO: params.employeeId } });
    if (!employee) {
        throw new GrievanceValidationError("Employee not found.");
    }
    if (!params.subject.trim() || !params.description.trim()) {
        throw new GrievanceValidationError("subject and description are required.");
    }

    const attachmentUrls = Array.from(
        new Set((params.attachmentUrls ?? []).map((u) => u.trim()).filter(Boolean)),
    ).slice(0, 10);

    const slaDays = await PolicyConfigService.get<number>("grievance.sla_days");
    const slaDeadline = new Date();
    slaDeadline.setDate(slaDeadline.getDate() + slaDays);

    // A request about one's own personal data goes to the security contact, who answers for it.
    const aboutData = /personal data/i.test(params.category ?? "");
    const grievance = await prisma.grievance.create({
        data: {
            employeeId: params.employeeId,
            subject: params.subject.trim(),
            description: params.description.trim(),
            category: params.category?.trim() || null,
            attachmentUrls,
            slaDeadline,
        },
    });

    if (params.anonymous) await prisma.$executeRaw`insert into hr_grievance_anonymous (grievance_id) values (${grievance.id}) on conflict do nothing`;

    await AuditService.logAction({
        action: "Submitted Grievance",

        moduleName: "HRMS.Grievance",
        recordId: grievance.id,
        targetEmpno: params.employeeId,
        entityType: "Grievance",
        entityId: grievance.id,
        newValue: { employeeId: params.employeeId, subject: params.subject },
    });

    // Told about every new issue: HR, the department head, Finance and senior management. When it is raised
    // anonymously only HR and senior management are told who raised it.
    const hrUsers = await usersHolding("grievance", "edit");
    const seniors = await prisma.user.findMany({ where: { role: { in: [Role.MANAGEMENT, Role.SENIOR_MANAGER, "DIRECTOR" as Role] } }, select: { employee_id: true } });
    const heads = await resolveApproverCandidates(params.employeeId, ApprovalStage.MANAGER);
    const finance = (await PolicyConfigService.get<string>("payroll.confirmer_empno")) || "EMP006";
    const knows = new Set([...hrUsers.map((u) => u.employee_id), ...seniors.map((u) => u.employee_id)].filter(Boolean));
    const recipients = Array.from(new Set([...knows, ...heads, finance])).filter((e) => e && e !== params.employeeId);
    // A notification that cannot be delivered must never lose the issue the person has just raised.
    await Promise.all(
        recipients.map((recipientEmployeeId) =>

            NotificationService.send({
                recipientEmployeeId,
                type: "grievance_submitted",
                title: `New issue raised: ${grievance.subject}`,
                body: `${params.anonymous && !knows.has(recipientEmployeeId) ? "Someone" : employee.name} raised an issue (answer due in ${slaDays} day(s)). "${grievance.description.slice(0, 200)}"`,

                relatedEntityType: "Grievance",
                relatedEntityId: grievance.id,
                severity: "info",
                requiresAction: true,
                dedupeKey: `grievance-submitted:${grievance.id}:${recipientEmployeeId}`,
            }).catch((e) => console.error("[grievance] could not notify", recipientEmployeeId, e?.code ?? e))
        )
    );

    return grievance;
}

export async function listMyGrievances(employeeId: string) {
    return prisma.grievance.findMany({ where: { employeeId }, orderBy: { createdAt: "desc" } });
}

/** HR's org-level list: every issue, optionally filtered by status - the
 * shared table (F7 spec) shows status/deadline/description/raised-by/
 * assignee, completion state only, not a re-implementation of the
 * assignee's own working detail. */
export async function listAllGrievances(status?: GrievanceStatus) {
    return prisma.grievance.findMany({
        where: status ? { status } : undefined,
        orderBy: { createdAt: "desc" },
        include: {
            employee: { select: { name: true, EMPNO: true } },
            assignee: { select: { name: true, EMPNO: true } },
        },
    });
}

export async function listGrievancesAssignedToMe(assigneeEmpno: string) {
    return prisma.grievance.findMany({
        where: { assigneeEmpno },
        orderBy: { createdAt: "desc" },
        include: { employee: { select: { name: true, EMPNO: true } } },
    });
}

/** HR-only: assign (or reassign) an issue to whoever owns fixing it.
 * Allowed any time before the issue is finalized (RESOLVED/CLOSED) - a
 * stalled assignee can be handed off to someone else. */
export async function assignGrievance(params: { grievanceId: string; assigneeEmpno: string }) {
    const grievance = await prisma.grievance.findUnique({ where: { id: params.grievanceId } });
    if (!grievance) {
        throw new GrievanceValidationError("We couldn't find grievance. It may have been moved or removed.");
    }
    if (grievance.status === "RESOLVED" || grievance.status === "CLOSED") {
        throw new GrievanceValidationError(`Cannot reassign a ${grievance.status} issue.`);
    }
    const assignee = await prisma.employee.findUnique({ where: { EMPNO: params.assigneeEmpno } });
    if (!assignee) {
        throw new GrievanceValidationError("We couldn't find assignee. It may have been moved or removed.");
    }

    const updated = await prisma.grievance.update({
        where: { id: params.grievanceId },
        data: { assigneeEmpno: params.assigneeEmpno, status: grievance.status === "OPEN" ? "ASSIGNED" : grievance.status },
    });

    await AuditService.logAction({
        action: "Assigned Grievance",
        moduleName: "HRMS.Grievance",
        recordId: grievance.id,
        targetEmpno: grievance.employeeId,
        entityType: "Grievance",
        entityId: grievance.id,
        fieldName: "assigneeEmpno",
        previousValue: { assigneeEmpno: grievance.assigneeEmpno },
        newValue: { assigneeEmpno: params.assigneeEmpno },
    });

    await NotificationService.send({
        recipientEmployeeId: params.assigneeEmpno,
        type: "grievance_assigned",
        title: `You were assigned an issue: ${grievance.subject}`,
        body: grievance.description.slice(0, 200),
        relatedEntityType: "Grievance",
        relatedEntityId: grievance.id,
        severity: "info",
        requiresAction: true,
        dedupeKey: `grievance-assigned:${grievance.id}:${params.assigneeEmpno}`,
    });

    return updated;
}

export async function updateGrievanceStatus(params: {
    grievanceId: string;
    status: GrievanceStatus;
    resolution?: string;
    /** Omit for an HR actor (unrestricted, any valid transition). Set to
     * the caller's own empno for an assignee acting on their own issue -
     * restricted to IN_PROGRESS/RESOLVED, never CLOSED (that's HR's final
     * call - "status flows back to HR"). */
    actingAsAssigneeEmpno?: string;
}) {
    const grievance = await prisma.grievance.findUnique({ where: { id: params.grievanceId } });
    if (!grievance) {
        throw new GrievanceValidationError("We couldn't find grievance. It may have been moved or removed.");
    }
    if (params.actingAsAssigneeEmpno) {
        if (grievance.assigneeEmpno !== params.actingAsAssigneeEmpno) {
            throw new GrievanceValidationError("You are not the assignee for this issue.");
        }
        if (!ASSIGNEE_ALLOWED_TRANSITIONS.includes(params.status)) {
            throw new GrievanceValidationError("As the assignee, you can only mark an issue In Progress or Resolved.");
        }
    }
    if (!VALID_TRANSITIONS[grievance.status].includes(params.status)) {
        throw new GrievanceValidationError(`Cannot move a ${grievance.status} grievance to ${params.status}.`);
    }
    if ((params.status === "RESOLVED" || params.status === "CLOSED") && !params.resolution?.trim() && !grievance.resolution) {
        throw new GrievanceValidationError("A resolution note is needed to resolve or close a grievance.");
    }

    const isResolving = params.status === "RESOLVED" && grievance.status !== "RESOLVED";

    const updated = await prisma.grievance.update({
        where: { id: params.grievanceId },
        data: {
            status: params.status,
            resolution: params.resolution?.trim() || grievance.resolution,
            resolvedAt: isResolving ? new Date() : grievance.resolvedAt,
        },
    });

    await AuditService.logAction({
        action: `Grievance status changed to ${params.status}`,
        moduleName: "HRMS.Grievance",
        recordId: grievance.id,
        targetEmpno: grievance.employeeId,
        entityType: "Grievance",
        entityId: grievance.id,
        fieldName: "status",
        previousValue: { status: grievance.status },
        newValue: { status: params.status, resolution: params.resolution },
    });

    if (params.status === "RESOLVED" || params.status === "CLOSED") {
        await NotificationService.send({
            recipientEmployeeId: grievance.employeeId,
            type: "grievance_resolved",
            title: `Your issue "${grievance.subject}" was ${params.status.toLowerCase()}`,
            body: updated.resolution ? `Resolution: ${updated.resolution}` : `Status updated to ${params.status}.`,
            relatedEntityType: "Grievance",
            relatedEntityId: grievance.id,
            severity: "info",
            requiresAction: false,
            dedupeKey: `grievance-${params.status.toLowerCase()}:${grievance.id}`,
        });
    }

    return updated;
}
