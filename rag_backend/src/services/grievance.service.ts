import { GrievanceStatus, Role } from "@prisma/client";
import prisma from "../prisma/client";
import { PolicyConfigService } from "./policyConfig.service";
import { AuditService } from "./audit.service";
import { NotificationService } from "./notification.service";

export class GrievanceValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "GrievanceValidationError";
    }
}

const VALID_TRANSITIONS: Record<GrievanceStatus, GrievanceStatus[]> = {
    OPEN: ["IN_PROGRESS", "RESOLVED", "CLOSED"],
    IN_PROGRESS: ["RESOLVED", "CLOSED"],
    RESOLVED: ["CLOSED", "IN_PROGRESS"],
    CLOSED: [],
};

export async function submitGrievance(params: { employeeId: string; subject: string; description: string }) {
    const employee = await prisma.employee.findUnique({ where: { EMPNO: params.employeeId } });
    if (!employee) {
        throw new GrievanceValidationError("Employee not found.");
    }
    if (!params.subject.trim() || !params.description.trim()) {
        throw new GrievanceValidationError("subject and description are required.");
    }

    const slaDays = await PolicyConfigService.get<number>("grievance.sla_days");
    const slaDeadline = new Date();
    slaDeadline.setDate(slaDeadline.getDate() + slaDays);

    const grievance = await prisma.grievance.create({
        data: {
            employeeId: params.employeeId,
            subject: params.subject.trim(),
            description: params.description.trim(),
            slaDeadline,
        },
    });

    await AuditService.logAction({
        action: "Submitted Grievance",
        moduleName: "HRMS.Grievance",
        recordId: grievance.id,
        newValue: { employeeId: params.employeeId, subject: params.subject },
    });

    const hrUsers = await prisma.user.findMany({ where: { role: Role.HR, department_id: "dept-hr" }, select: { employee_id: true } });
    const hrRecipients = Array.from(new Set(hrUsers.map((u) => u.employee_id))).filter(Boolean);
    await Promise.all(
        hrRecipients.map((recipientEmployeeId) =>
            NotificationService.send({
                recipientEmployeeId,
                type: "grievance_submitted",
                title: `New issue raised: ${grievance.subject}`,
                body: `${employee.name} raised an issue (SLA: ${slaDays} day(s)). "${grievance.description.slice(0, 200)}"`,
                relatedEntityType: "Grievance",
                relatedEntityId: grievance.id,
                severity: "info",
                requiresAction: true,
                dedupeKey: `grievance-submitted:${grievance.id}`,
            })
        )
    );

    return grievance;
}

export async function listMyGrievances(employeeId: string) {
    return prisma.grievance.findMany({ where: { employeeId }, orderBy: { createdAt: "desc" } });
}

export async function listAllGrievances(status?: GrievanceStatus) {
    return prisma.grievance.findMany({
        where: status ? { status } : undefined,
        orderBy: { createdAt: "desc" },
        include: { employee: { select: { name: true, EMPNO: true } } },
    });
}

export async function updateGrievanceStatus(params: {
    grievanceId: string;
    status: GrievanceStatus;
    resolution?: string;
}) {
    const grievance = await prisma.grievance.findUnique({ where: { id: params.grievanceId } });
    if (!grievance) {
        throw new GrievanceValidationError("Grievance not found.");
    }
    if (!VALID_TRANSITIONS[grievance.status].includes(params.status)) {
        throw new GrievanceValidationError(`Cannot move a ${grievance.status} grievance to ${params.status}.`);
    }
    if ((params.status === "RESOLVED" || params.status === "CLOSED") && !params.resolution?.trim() && !grievance.resolution) {
        throw new GrievanceValidationError("A resolution note is required to resolve or close a grievance.");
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
