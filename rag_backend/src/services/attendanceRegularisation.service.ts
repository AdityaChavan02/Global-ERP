import prisma from "../prisma/client";
import { NotificationService } from "./notification.service";

export class RegularisationError extends Error {}

/** UTC midnight for the given YYYY-MM-DD (or ISO) date string. */
function toDay(dateStr: string): Date {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) throw new RegularisationError("Invalid date.");
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

const ymd = (d: Date) => d.toISOString().slice(0, 10);

export interface CreateRegularisationInput {
    date: string;
    requestedPunchIn?: string | null;
    requestedPunchOut?: string | null;
    note: string;
}

export async function createRegularisation(empno: string, input: CreateRegularisationInput) {
    const note = (input.note ?? "").trim();
    if (!note) throw new RegularisationError("A note explaining the correction is required.");
    if (!input.requestedPunchIn && !input.requestedPunchOut) {
        throw new RegularisationError("Set at least one of the punch-in / punch-out times.");
    }
    const day = toDay(input.date);
    if (day.getTime() > Date.now()) throw new RegularisationError("You cannot regularise a future day.");

    const emp = await prisma.employee.findUnique({
        where: { EMPNO: empno },
        select: { reportingManagerId: true, name: true },
    });

    const open = await prisma.attendanceRegularisation.findFirst({
        where: { employeeId: empno, date: day, status: "PENDING" },
    });
    if (open) throw new RegularisationError("You already have a pending request for that day.");

    const row = await prisma.attendanceRegularisation.create({
        data: {
            employeeId: empno,
            date: day,
            requestedPunchIn: input.requestedPunchIn ? new Date(input.requestedPunchIn) : null,
            requestedPunchOut: input.requestedPunchOut ? new Date(input.requestedPunchOut) : null,
            note,
            approverEmpno: emp?.reportingManagerId ?? null,
        },
    });

    if (emp?.reportingManagerId) {
        await NotificationService.send({
            recipientEmployeeId: emp.reportingManagerId,
            type: "attendance_regularisation_pending",
            title: "Attendance regularisation request",
            body: `${emp.name ?? empno} asked to correct their punches for ${ymd(day)}.`,
            relatedEntityType: "AttendanceRegularisation",
            relatedEntityId: row.id,
            requiresAction: true,
            dedupeKey: `regularisation:${row.id}`,
        }).catch(() => { /* the request is filed regardless */ });
    }

    return row;
}

export function listMine(empno: string) {
    return prisma.attendanceRegularisation.findMany({
        where: { employeeId: empno },
        orderBy: { createdAt: "desc" },
    });
}

export function listForManager(empno: string) {
    return prisma.attendanceRegularisation.findMany({
        where: { approverEmpno: empno, status: "PENDING" },
        orderBy: { createdAt: "asc" },
        include: { employee: { select: { name: true, EMPNO: true, department: true } } },
    });
}

export async function decideRegularisation(
    id: string,
    decider: { empno: string; isHr: boolean },
    decision: "APPROVED" | "REJECTED",
    remark?: string,
) {
    const row = await prisma.attendanceRegularisation.findUnique({ where: { id } });
    if (!row) throw new RegularisationError("Request not found.");
    if (row.status !== "PENDING") throw new RegularisationError("This request has already been decided.");
    if (row.approverEmpno !== decider.empno && !decider.isHr) {
        throw new RegularisationError("Only the reporting manager or HR can decide this request.");
    }

    const updated = await prisma.$transaction(async (tx) => {
        const u = await tx.attendanceRegularisation.update({
            where: { id },
            data: {
                status: decision,
                decidedAt: new Date(),
                decisionRemark: remark?.trim() || null,
                approverEmpno: decider.empno,
            },
        });

        if (decision === "APPROVED") {
            const existing = await tx.attendanceRecord.findUnique({
                where: { employeeId_date: { employeeId: row.employeeId, date: row.date } },
            });
            const punchIn = row.requestedPunchIn ?? existing?.punchIn ?? null;
            const punchOut = row.requestedPunchOut ?? existing?.punchOut ?? null;
            const hoursWorked = punchIn && punchOut
                ? (punchOut.getTime() - punchIn.getTime()) / 3_600_000
                : existing?.hoursWorked ?? null;
            await tx.attendanceRecord.upsert({
                where: { employeeId_date: { employeeId: row.employeeId, date: row.date } },
                create: {
                    employeeId: row.employeeId,
                    date: row.date,
                    punchIn,
                    punchOut,
                    hoursWorked,
                    source: "manual",
                },
                update: {
                    punchIn,
                    punchOut,
                    hoursWorked,
                    source: existing?.source === "device" ? "mixed" : existing?.source ?? "manual",
                    needsReview: false,
                },
            });
        }
        return u;
    });

    await NotificationService.send({
        recipientEmployeeId: row.employeeId,
        type: "attendance_regularisation_decided",
        title: `Regularisation ${decision === "APPROVED" ? "approved" : "rejected"}`,
        body: `Your request to correct ${ymd(row.date)} was ${decision === "APPROVED" ? "approved" : "rejected"}.`,
        relatedEntityType: "AttendanceRegularisation",
        relatedEntityId: row.id,
        dedupeKey: `regularisation-decided:${row.id}`,
    }).catch(() => { /* decision stands regardless */ });

    return updated;
}

/**
 * HR-initiated attendance correction: creates the regularisation record as
 * APPROVED and applies the punch update in one transaction. HR is the
 * authority, so no approval loop is needed.
 */
export async function createHrRegularisation(
    hrEmpno: string,
    targetEmpno: string,
    input: CreateRegularisationInput,
) {
    const note = (input.note ?? "").trim();
    if (!note) throw new RegularisationError("A note explaining the correction is required.");
    if (!input.requestedPunchIn && !input.requestedPunchOut) {
        throw new RegularisationError("Set at least one of the punch-in / punch-out times.");
    }
    const day = toDay(input.date);
    if (day.getTime() > Date.now()) throw new RegularisationError("You cannot regularise a future day.");

    const emp = await prisma.employee.findUnique({
        where: { EMPNO: targetEmpno },
        select: { name: true },
    });
    if (!emp) throw new RegularisationError("Employee not found.");

    const row = await prisma.$transaction(async (tx) => {
        const reg = await tx.attendanceRegularisation.create({
            data: {
                employeeId: targetEmpno,
                date: day,
                requestedPunchIn: input.requestedPunchIn ? new Date(input.requestedPunchIn) : null,
                requestedPunchOut: input.requestedPunchOut ? new Date(input.requestedPunchOut) : null,
                note: `[HR correction] ${note}`,
                approverEmpno: hrEmpno,
                status: "APPROVED",
                decidedAt: new Date(),
            },
        });

        const existing = await tx.attendanceRecord.findUnique({
            where: { employeeId_date: { employeeId: targetEmpno, date: day } },
        });
        const punchIn = reg.requestedPunchIn ?? existing?.punchIn ?? null;
        const punchOut = reg.requestedPunchOut ?? existing?.punchOut ?? null;
        const hoursWorked = punchIn && punchOut
            ? (punchOut.getTime() - punchIn.getTime()) / 3_600_000
            : existing?.hoursWorked ?? null;
        await tx.attendanceRecord.upsert({
            where: { employeeId_date: { employeeId: targetEmpno, date: day } },
            create: {
                employeeId: targetEmpno,
                date: day,
                punchIn,
                punchOut,
                hoursWorked,
                source: "manual",
            },
            update: {
                punchIn,
                punchOut,
                hoursWorked,
                source: existing?.source === "device" ? "mixed" : existing?.source ?? "manual",
                needsReview: false,
            },
        });

        return reg;
    });

    await NotificationService.send({
        recipientEmployeeId: targetEmpno,
        type: "attendance_regularisation_decided",
        title: "HR corrected your attendance",
        body: `Your attendance for ${ymd(day)} was corrected by HR: ${note}`,
        relatedEntityType: "AttendanceRegularisation",
        relatedEntityId: row.id,
        dedupeKey: `regularisation-hr:${row.id}`,
    }).catch(() => { /* correction stands regardless */ });

    return row;
}
