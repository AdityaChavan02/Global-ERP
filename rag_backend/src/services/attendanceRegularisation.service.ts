import { askSeniors, inform, isDirectorEmpno, isManagerApplicant, managersAmong, SeniorOnlyError } from "./seniorOnly.service";
import { fixNightTimes } from "../utils/dayRows";
import { registerQuickDecider } from "./notificationActions";
import { ApprovalStage, Prisma } from "@prisma/client";
import { resolveApproverCandidates } from "./approvalWorkflow.service";
import { usersHolding } from "../utils/areaAccess";
import prisma from "../prisma/client";
import { markPayrollDirty } from "./payrollRefreshQueue";
import { reassessRecord, foldEmployeeDay } from "./biometricAttendance.service";
import { recomputePenalties, monthRangeOf } from "./attendancePenalty.service";
import { NotificationService } from "./notification.service";
import { AuditService } from "./audit.service";

export class RegularisationError extends Error {}

/** UTC midnight for the given YYYY-MM-DD (or ISO) date string. */
function toDay(dateStr: string): Date {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) throw new RegularisationError("Invalid date.");
    // India midnight, the same day key the punch machine saves, so a correction updates that row.
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr);
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

const ymd = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

const spanH = (a: Date | null | undefined, b: Date | null | undefined) => (a && b && b > a ? (b.getTime() - a.getTime()) / 3_600_000 : 0);
/** Total hours of a day: the time between each way-in and its way-out, both pairs for double-shift people. */
export const totalHours = (r: { punchIn: Date | null; punchOut: Date | null; punchIn2?: Date | null; punchOut2?: Date | null }) => {
    const t = spanH(r.punchIn, r.punchOut) + spanH(r.punchIn2, r.punchOut2);
    return t > 0 ? t : null;
};

/**
 * Puts an approved correction on the day's record and recalculates the day's total hours from the resulting punches
 * (never from a stale stored figure). Returns the punches as they were before, for the audit trail.
 */
async function applyCorrection(tx: Prisma.TransactionClient, employeeId: string, date: Date, reqIn: Date | null, reqOut: Date | null, clearIn = false, clearOut = false) {
    const day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const existing = await tx.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId, date: day } } });
    const punchIn = clearIn ? null : reqIn ?? existing?.punchIn ?? null;
    const fixed = fixNightTimes({
        punchIn,
        punchOut: clearOut ? null : reqOut ?? existing?.punchOut ?? null,
        punchIn2: existing?.punchIn2 ?? null,
        punchOut2: existing?.punchOut2 ?? null,
        hoursWorked: existing?.hoursWorked ?? null,
    });
    const punchOut = fixed.punchOut;
    const hoursWorked = totalHours({ punchIn, punchOut, punchIn2: existing?.punchIn2, punchOut2: fixed.punchOut2 });
    await tx.attendanceRecord.upsert({
        where: { employeeId_date: { employeeId, date: day } },
        create: { employeeId, date: day, punchIn, punchOut, hoursWorked, source: "manual" },
        update: { punchIn, punchOut, punchOut2: fixed.punchOut2, hoursWorked, source: existing?.source === "device" ? "mixed" : existing?.source ?? "manual", needsReview: false },
    });
    return existing ? { punchIn: existing.punchIn, punchOut: existing.punchOut } : null;
}

/** After a correction lands: flags, penalties and the month's payroll all follow the new hours. */
async function settleAfterCorrection(employeeId: string, date: Date) {
    await reassessRecord(employeeId, date).catch((e) => console.error("[regularisation] reassess failed:", e));
    await recomputePenalties([employeeId], monthRangeOf(date)).catch((e) => console.error("[regularisation] penalties failed:", e));
    markPayrollDirty([employeeId], date);
}

export interface CreateRegularisationInput {
    date: string;
    requestedPunchIn?: string | null;
    requestedPunchOut?: string | null;
    /** Remove that time from the day instead of changing it. */
    clearPunchIn?: boolean;
    clearPunchOut?: boolean;
    note: string;
}
const wantsChange = (i: CreateRegularisationInput) => !!(i.requestedPunchIn || i.requestedPunchOut || i.clearPunchIn || i.clearPunchOut);
const flags = (i: CreateRegularisationInput) => ({ clearPunchIn: !!i.clearPunchIn && !i.requestedPunchIn, clearPunchOut: !!i.clearPunchOut && !i.requestedPunchOut });

/**
 * Someone who punches with the phone (face and place checked) cannot correct a day themselves, and neither can anyone raise it for them:
 * a missed punch is made with the phone, and a punch already accepted is final. Only HR rectifies it, and management is told.
 */
export async function phoneOnly(empno: string, day: Date): Promise<boolean> {
    const { allowedFor } = await import("./phonePunch.service");
    if (await allowedFor(empno)) return true;
    const end = new Date(day.getTime() + 24 * 3600_000);
    return (await prisma.biometricPunch.count({ where: { deviceSerial: "PHONE", deviceUserId: empno, punchAt: { gte: day, lt: end } } })) > 0;
}
const LOCKED = "You punch with the phone, so a correction cannot be raised here. Punch with the phone. If a punch that was already accepted is wrong, ask HR.";

/** HR changed the day of someone who punches with the phone: management is told, with who and why. */
async function tellManagement(by: string | null, targetEmpno: string, name: string, day: Date, note: string) {
    const { usersHolding } = await import("../utils/areaAccess");
    for (const u of await usersHolding("insights", "edit")) {
        if (u.employee_id === targetEmpno) continue;
        await NotificationService.send({
            recipientEmployeeId: u.employee_id, type: "attendance_hr_rectified", title: `HR rectified a phone punch day: ${name}`,
            body: `${ymd(day)}: ${note}${by ? ` (by ${by})` : ""}`, relatedEntityType: "Attendance", relatedEntityId: targetEmpno, severity: "warning",
            dedupeKey: `hr-rectify:${targetEmpno}:${ymd(day)}:${Date.now()}`,
        }).catch(() => null);
    }
}

export async function createRegularisation(empno: string, input: CreateRegularisationInput) {
    const note = (input.note ?? "").trim();
    if (!note) throw new RegularisationError("Please add a note explaining the correction.");
    if (!wantsChange(input)) {
        throw new RegularisationError("Set or clear at least one of the punch-in / punch-out times.");
    }
    const day = toDay(input.date);
    if (day.getTime() > Date.now()) throw new RegularisationError("You can't yet regularise a future day.");
    if (await phoneOnly(empno, day)) throw new RegularisationError(LOCKED);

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
            ...flags(input),
            note,
            approverEmpno: emp?.reportingManagerId ?? null,
        },
    });

    await auditCorrection("Attendance correction requested", empno, row, null);
    // A manager's own correction goes to senior management; HR is only told.
    if (await isManagerApplicant(empno)) {
        const body = `${emp?.name?.trim() ?? empno} asks to correct their punches for ${ymd(day)}. Reason: ${note}`;
        await askSeniors({ type: "regularisation_senior", title: "Attendance correction from a manager", body, entityType: "AttendanceRegularisation", entityId: row.id, key: `regularisation-senior:${row.id}` }, empno);
        await inform("attendance", { title: "A manager asked for an attendance correction", body, entityType: "AttendanceRegularisation", entityId: row.id, key: `regularisation-hr-fyi:${row.id}` }, [empno]);
        markPayrollDirty([row.employeeId], row.date);
        return row;
    }

    // The reporting manager and the department's head; with neither, it goes straight to HR.
    const heads = (await resolveApproverCandidates(empno, ApprovalStage.MANAGER)).filter((h) => h !== empno);
    for (const head of heads) {
        await NotificationService.send({
            recipientEmployeeId: head,
            type: "attendance_regularisation_pending",
            title: "Attendance regularisation request",
            body: `${emp?.name ?? empno} asked to correct their punches for ${ymd(day)}.`,
            relatedEntityType: "AttendanceRegularisation",
            relatedEntityId: row.id,
            requiresAction: true,
            dedupeKey: `regularisation:${row.id}:${head}`,
        }).catch(() => { /* the request is filed regardless */ });
    }
    if (heads.length === 0) await notifyHr(row.id, empno, day, note, null);

    markPayrollDirty([row.employeeId], row.date);
    return row;
}

export function listMine(empno: string) {
    return prisma.attendanceRegularisation.findMany({
        where: { employeeId: empno },
        orderBy: { createdAt: "desc" },
    });
}

export function listForManager(empno: string, teamEmpnos: string[] = []) {
    return prisma.attendanceRegularisation.findMany({
        where: { status: "PENDING", OR: [{ approverEmpno: empno }, { employeeId: { in: teamEmpnos.filter((e) => e !== empno) } }] },
        orderBy: { createdAt: "asc" },
        include: { employee: { select: { name: true, EMPNO: true, department: true } } },
    });
}

/** HR puts right the time a person asked for, before deciding. The person is told what it was changed to. */
export async function editRequestedTimes(id: string, hrEmpno: string, inTime?: string, outTime?: string) {
    const row = await prisma.attendanceRegularisation.findUnique({ where: { id } });
    if (!row) throw new RegularisationError("We couldn't find request. It may have been moved or removed.");
    if (row.status !== "PENDING" && row.status !== "FORWARDED") throw new RegularisationError("This request has already been decided.");
    if (row.employeeId === hrEmpno) throw new RegularisationError("Someone else has to change your own request.");
    const clock = /^([01]\d|2[0-3]):[0-5]\d$/;
    const at = (hm: string | undefined, was: Date | null) => {
        if (!hm) return was;
        if (!clock.test(hm)) throw new RegularisationError("Give the time as hours and minutes.");
        return new Date(`${ymd(was ?? row.date)}T${hm}:00+05:30`);
    };
    const requestedPunchIn = at(inTime, row.requestedPunchIn), requestedPunchOut = at(outTime, row.requestedPunchOut);
    const updated = await prisma.attendanceRegularisation.update({
        where: { id, status: row.status },
        data: { requestedPunchIn, requestedPunchOut, ...(inTime ? { clearPunchIn: false } : {}), ...(outTime ? { clearPunchOut: false } : {}) },
    });
    const show = (d: Date | null) => (d ? d.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" }) : "no change");
    await NotificationService.send({
        recipientEmployeeId: row.employeeId, type: "attendance_regularisation_edited", title: "HR changed the time you asked for",
        body: `For ${ymd(row.date)}: in ${show(requestedPunchIn)}, out ${show(requestedPunchOut)}.`,
        relatedEntityType: "AttendanceRegularisation", relatedEntityId: row.id, dedupeKey: `regularisation-edit:${row.id}:${Date.now()}`,
    }).catch(() => { /* the change stands regardless */ });
    await auditCorrection("Attendance correction time changed by HR", hrEmpno, updated, null, { wasIn: row.requestedPunchIn, wasOut: row.requestedPunchOut });
    return updated;
}

export async function decideRegularisation(
    id: string,
    decider: { empno: string; isHr: boolean; teamEmpnos?: string[] },
    decision: "APPROVED" | "REJECTED",
    remark?: string,
) {
    const row = await prisma.attendanceRegularisation.findUnique({ where: { id } });
    if (!row) throw new RegularisationError("We couldn't find request. It may have been moved or removed.");
    if (row.status !== "PENDING" && row.status !== "FORWARDED") throw new RegularisationError("This request has already been decided.");
    // Nobody, HR included, decides a change to their own attendance.
    if (row.employeeId === decider.empno) throw new RegularisationError("Someone else has to decide your own request.");
    const managers = await isManagerApplicant(row.employeeId);
    const senior = await isDirectorEmpno(decider.empno);
    if (managers && !senior) throw new RegularisationError(new SeniorOnlyError().message);
    const final = managers ? senior : decider.isHr;
    const inTeam = row.approverEmpno === decider.empno || (decider.teamEmpnos ?? []).includes(row.employeeId);
    if (!final && !inTeam) {
        throw new RegularisationError("Only the department head or HR can act on this request.");
    }

    // A department head never changes attendance: they add their reason and pass it to HR (or turn it down).
    if (!final) {
        if (row.status !== "PENDING") throw new RegularisationError("This request is already with HR.");
        const reason = (remark ?? "").trim();
        if (!reason) throw new RegularisationError("Give a reason - HR reads it before deciding.");
        const passed = await prisma.attendanceRegularisation.update({
            where: { id, status: "PENDING" },
            data: decision === "APPROVED"
                ? { status: "FORWARDED", hodReason: reason, forwardedBy: decider.empno, forwardedAt: new Date() }
                : { status: "REJECTED", decisionRemark: reason, approverEmpno: decider.empno, decidedAt: new Date() },
        });
        await NotificationService.send({
            recipientEmployeeId: row.employeeId,
            type: "attendance_regularisation_decided",
            title: decision === "APPROVED" ? "Your correction is with HR" : "Regularisation rejected",
            body: decision === "APPROVED" ? `Your department head sent your request for ${ymd(row.date)} to HR for review.` : `Your request to correct ${ymd(row.date)} was rejected: ${reason}`,
            relatedEntityType: "AttendanceRegularisation",
            relatedEntityId: row.id,
            dedupeKey: `regularisation-fwd:${row.id}:${decision}`,
        }).catch(() => { /* decision stands regardless */ });
        if (decision === "APPROVED") await notifyHr(id, row.employeeId, row.date, reason, decider.empno);
        return passed;
    }

    const updated = await prisma.$transaction(async (tx) => {
        const u = await tx.attendanceRegularisation.update({
            where: { id, status: row.status },
            data: {
                status: decision,
                decidedAt: new Date(),
                decisionRemark: remark?.trim() || null,
                approverEmpno: decider.empno,
            },
        });

        if (decision === "APPROVED") await applyCorrection(tx, row.employeeId, row.date, row.requestedPunchIn, row.requestedPunchOut, row.clearPunchIn, row.clearPunchOut);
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
    await auditCorrection(`Attendance correction ${decision.toLowerCase()}`, decider.empno, row, null, { remark: remark ?? null });
    if (decision === "APPROVED") await settleAfterCorrection(row.employeeId, row.date);
    if (managers) await inform("attendance", { title: `Attendance correction ${decision.toLowerCase()} by senior management`, body: `For ${ymd(row.date)}.`, entityType: "AttendanceRegularisation", entityId: row.id, key: `regularisation-hr-done:${row.id}` }, [row.employeeId]);

    return updated;
}

registerQuickDecider("regularisation_senior", async (id, ctx) => {
    await decideRegularisation(id, { empno: ctx.empno, isHr: false }, ctx.decision, ctx.remark);
});
registerQuickDecider("attendance_regularisation_pending", async (id, ctx) => {
    const { usersHolding } = await import("../utils/areaAccess");
    const isHr = (await usersHolding("attendance", "edit")).some((u) => u.employee_id === ctx.empno);
    await decideRegularisation(id, { empno: ctx.empno, isHr }, ctx.decision, ctx.remark);
});

/**
 * HR-initiated attendance correction: creates the regularisation record as
 * APPROVED and applies the punch update in one transaction. HR is the
 * authority, so no approval loop is needed.
 */
export async function createHrRegularisation(
    hrEmpno: string | null,
    targetEmpno: string,
    input: CreateRegularisationInput,
) {
    const note = (input.note ?? "").trim();
    if (!note) throw new RegularisationError("Please add a note explaining the correction.");
    if (!wantsChange(input)) {
        throw new RegularisationError("Set or clear at least one of the punch-in / punch-out times.");
    }
    const day = toDay(input.date);
    if (day.getTime() > Date.now()) throw new RegularisationError("You can't yet regularise a future day.");

    const emp = await prisma.employee.findUnique({
        where: { EMPNO: targetEmpno },
        select: { name: true },
    });
    if (!emp) throw new RegularisationError("Employee not found.");
    // HR never changes its own attendance, and a manager's correction is for senior management to approve, so neither is applied here.
    if (targetEmpno === hrEmpno) return createRegularisation(targetEmpno, input);
    if (await isManagerApplicant(targetEmpno)) return raiseForSeniors(hrEmpno, targetEmpno, emp.name, day, input, `[HR correction] ${note}`);

    let before: { punchIn: Date | null; punchOut: Date | null } | null = null;
    const row = await prisma.$transaction(async (tx) => {
        const reg = await tx.attendanceRegularisation.create({
            data: {
                employeeId: targetEmpno,
                date: day,
                requestedPunchIn: input.requestedPunchIn ? new Date(input.requestedPunchIn) : null,
                requestedPunchOut: input.requestedPunchOut ? new Date(input.requestedPunchOut) : null,
            ...flags(input),
                note: `[HR correction] ${note}`,
                approverEmpno: hrEmpno,
                status: "APPROVED",
                decidedAt: new Date(),
            },
        });

        before = await applyCorrection(tx, targetEmpno, day, reg.requestedPunchIn, reg.requestedPunchOut, reg.clearPunchIn, reg.clearPunchOut);

        return reg;
    });

    if (await phoneOnly(targetEmpno, day)) await tellManagement(hrEmpno, targetEmpno, emp.name, day, note);
    await NotificationService.send({
        recipientEmployeeId: targetEmpno,
        type: "attendance_regularisation_decided",
        title: "HR corrected your attendance",
        body: `Your attendance for ${ymd(day)} was corrected by HR: ${note}`,
        relatedEntityType: "AttendanceRegularisation",
        relatedEntityId: row.id,
        dedupeKey: `regularisation-hr:${row.id}`,
    }).catch(() => { /* correction stands regardless */ });

    await auditCorrection("HR corrected attendance", hrEmpno, row, before);
    await tellHrOfCorrection(row.id, targetEmpno, day, note, hrEmpno, row.requestedPunchIn, row.requestedPunchOut);
    await settleAfterCorrection(row.employeeId, row.date);
    return row;
}

/** Someone else raises a correction for a manager: it waits for senior management, and nobody else can approve it. */
async function raiseForSeniors(byEmpno: string | null, managerEmpno: string, name: string | null, day: Date, input: CreateRegularisationInput, note: string) {
    const open = await prisma.attendanceRegularisation.findFirst({ where: { employeeId: managerEmpno, date: day, status: { in: ["PENDING", "FORWARDED"] } } });
    if (open) throw new RegularisationError("There is already an open request for that day.");
    const row = await prisma.attendanceRegularisation.create({
        data: {
            employeeId: managerEmpno,
            date: day,
            requestedPunchIn: input.requestedPunchIn ? new Date(input.requestedPunchIn) : null,
            requestedPunchOut: input.requestedPunchOut ? new Date(input.requestedPunchOut) : null,
            ...flags(input),
            note,
            status: "PENDING",
            approverEmpno: null,
            raisedBy: byEmpno,
        },
    });
    await auditCorrection("Correction raised for a manager", byEmpno, row, null);
    const body = `A correction was asked for ${name?.trim() ?? managerEmpno} for ${ymd(day)}. Reason: ${note}`;
    await askSeniors({ type: "regularisation_senior", title: "Attendance correction for a manager", body, entityType: "AttendanceRegularisation", entityId: row.id, key: `regularisation-senior:${row.id}` }, managerEmpno);
    markPayrollDirty([managerEmpno], day);
    return row;
}

/** What HR still has to decide: everything a department head has passed on, plus requests from people with no head to pass them. */
/** Managers' own corrections are not HR's to decide, so they are not in this queue. */
export async function listForHr() {
    const rows = await prisma.attendanceRegularisation.findMany({
        where: { OR: [{ status: "FORWARDED" }, { status: "PENDING", approverEmpno: null }] },
        orderBy: { createdAt: "asc" },
        include: { employee: { select: { name: true, EMPNO: true, department: true } } },
    });
    const managers = await managersAmong(rows.map((r) => r.employeeId));
    return rows.filter((r) => !managers.has(r.employeeId));
}

/**
 * A department head asks for a correction for someone on their team. It does not touch attendance:
 * it lands in HR's queue with the head's reason, and only HR approving it changes the record.
 */
export async function raiseForTeamMember(hodEmpno: string, targetEmpno: string, input: CreateRegularisationInput) {
    const reason = (input.note ?? "").trim();
    if (!reason) throw new RegularisationError("Give a reason for the correction.");
    if (!wantsChange(input)) {
        throw new RegularisationError("Set or clear at least one of the punch-in / punch-out times.");
    }
    const day = toDay(input.date);
    if (day.getTime() > Date.now()) throw new RegularisationError("You can't yet regularise a future day.");
    const emp = await prisma.employee.findUnique({ where: { EMPNO: targetEmpno }, select: { name: true } });
    if (!emp) throw new RegularisationError("Employee not found.");
    if (await phoneOnly(targetEmpno, day)) throw new RegularisationError("This person punches with the phone, so the day cannot be corrected from here. They punch with the phone; if an accepted punch is wrong, HR rectifies it.");
    const open = await prisma.attendanceRegularisation.findFirst({
        where: { employeeId: targetEmpno, date: day, status: { in: ["PENDING", "FORWARDED"] } },
    });
    if (open) throw new RegularisationError("There is already an open request for that day.");

    if (await isManagerApplicant(targetEmpno)) return raiseForSeniors(hodEmpno, targetEmpno, emp.name, day, input, reason);

    const row = await prisma.attendanceRegularisation.create({
        data: {
            employeeId: targetEmpno,
            date: day,
            requestedPunchIn: input.requestedPunchIn ? new Date(input.requestedPunchIn) : null,
            requestedPunchOut: input.requestedPunchOut ? new Date(input.requestedPunchOut) : null,
            ...flags(input),
            note: reason,
            status: "FORWARDED",
            approverEmpno: hodEmpno,
            raisedBy: hodEmpno,
            hodReason: reason,
            forwardedBy: hodEmpno,
            forwardedAt: new Date(),
        },
    });
    await auditCorrection("Department head raised a correction", hodEmpno, row, null);
    await notifyHr(row.id, targetEmpno, day, reason, hodEmpno);
    await NotificationService.send({
        recipientEmployeeId: targetEmpno,
        type: "attendance_regularisation_decided",
        title: "A correction was requested for you",
        body: `Your department head asked HR to correct your attendance for ${ymd(day)}: ${reason}`,
        relatedEntityType: "AttendanceRegularisation",
        relatedEntityId: row.id,
        dedupeKey: `regularisation-raised:${row.id}`,
    }).catch(() => { /* request stands regardless */ });
    return row;
}

/** Tell every HR login that a correction is waiting for them (the only people who can approve it). */
async function notifyHr(rowId: string, employeeId: string, day: Date, reason: string, by: string | null) {
    try {
        // Whoever holds Attendance for everyone, and any HR login: not only logins with the HR role.
        const hrUsers = [...(await usersHolding("attendance", "edit")), ...(await prisma.user.findMany({ where: { role: "HR" }, select: { employee_id: true } }))];
        const emps = await prisma.employee.findMany({
            where: { EMPNO: { in: hrUsers.map((u) => u.employee_id) } },
            select: { EMPNO: true },
        });
        const who = await prisma.employee.findUnique({ where: { EMPNO: employeeId }, select: { name: true } });
        for (const hr of emps.filter((e) => e.EMPNO !== employeeId)) {
            await NotificationService.send({
                recipientEmployeeId: hr.EMPNO,
                type: "attendance_regularisation_pending",
                title: "Attendance correction waiting for HR",
                body: `${who?.name ?? employeeId}, ${ymd(day)}${by ? `, sent by ${by}` : ""}: ${reason}`,
                relatedEntityType: "AttendanceRegularisation",
                relatedEntityId: rowId,
                requiresAction: true,
                dedupeKey: `regularisation-hr:${rowId}:${hr.EMPNO}`,
            }).catch(() => { /* the request is queued regardless */ });
        }
    } catch { /* notification is a convenience; the HR queue still lists it */ }
}

const clock = (d: Date | null) => (d ? d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "unchanged");

/** A correction made straight away (no approval step) still goes to every HR login with its details, apart from whoever made it. */
async function tellHrOfCorrection(rowId: string, employeeId: string, day: Date, reason: string, by: string | null, punchIn: Date | null, punchOut: Date | null) {
    try {
        const hrUsers = [...(await usersHolding("attendance", "edit")), ...(await prisma.user.findMany({ where: { role: "HR" }, select: { employee_id: true } }))];
        const ids = [...new Set(hrUsers.map((u) => u.employee_id))].filter((id) => id !== by && id !== employeeId);
        const names = await prisma.employee.findMany({ where: { EMPNO: { in: [employeeId, ...(by ? [by] : [])] } }, select: { EMPNO: true, name: true } });
        const nameOf = (id: string | null) => names.find((n) => n.EMPNO === id)?.name ?? id ?? "HR";
        for (const id of ids) {
            await NotificationService.send({
                recipientEmployeeId: id,
                type: "attendance_regularisation_decided",
                title: "Attendance corrected",
                body: `${nameOf(employeeId)}, ${ymd(day)}: in ${clock(punchIn)}, out ${clock(punchOut)}. Reason: ${reason}. Corrected by ${nameOf(by)}.`,
                relatedEntityType: "AttendanceRegularisation",
                relatedEntityId: rowId,
                dedupeKey: `regularisation-hr-fyi:${rowId}:${id}`,
            }).catch(() => { /* the correction stands regardless */ });
        }
    } catch (e) {
        console.error("[regularisation] could not tell HR about the correction:", e);
    }
}

const timesOf = (r: { punchIn?: Date | null; punchOut?: Date | null } | null | undefined) => ({ punchIn: r?.punchIn?.toISOString() ?? null, punchOut: r?.punchOut?.toISOString() ?? null });

/** Writes one audit row for a correction: who did what, for whom, and the times before and after. */
async function auditCorrection(action: string, actorEmpno: string | null, row: { id: string; employeeId: string; date: Date; requestedPunchIn: Date | null; requestedPunchOut: Date | null; note?: string | null }, before: { punchIn?: Date | null; punchOut?: Date | null } | null, extra: Record<string, unknown> = {}) {
    const actor = actorEmpno ? await prisma.user.findFirst({ where: { employee_id: actorEmpno }, select: { id: true } }) : null;
    await AuditService.logAction({
        userId: actor?.id,
        action,
        moduleName: "HRMS.Attendance",
        recordId: row.id,
        entityType: "AttendanceRegularisation",
        entityId: row.id,
        targetEmpno: row.employeeId,
        previousValue: { day: ymd(row.date), ...timesOf(before) },
        newValue: { day: ymd(row.date), ...timesOf({ punchIn: row.requestedPunchIn, punchOut: row.requestedPunchOut }), reason: row.note ?? null, ...extra },
    });
}


/** Approved corrections HR can still undo for one person (newest first). */
export async function listUndoable(empno: string) {
    return prisma.attendanceRegularisation.findMany({
        where: { employeeId: empno, status: "APPROVED", reversedAt: null },
        orderBy: { date: "desc" },
        take: 40,
        select: { id: true, date: true, requestedPunchIn: true, requestedPunchOut: true, note: true, decidedAt: true },
    });
}

/**
 * Undo an approved correction. The correction stays on record (who undid it, when, and why); the day goes back to what
 * the scans say. A day that has no scans and exists only because of the correction is left with no times. Nothing is deleted.
 */
export async function reverseRegularisation(id: string, byEmpno: string | null, reason: string) {
    const why = String(reason ?? "").trim();
    if (why.length < 3) throw new RegularisationError("Give a reason for undoing it.");
    const row = await prisma.attendanceRegularisation.findUnique({ where: { id } });
    if (!row || row.status !== "APPROVED" || row.reversedAt) throw new RegularisationError("Only an approved correction that is still in force can be undone.");
    await prisma.attendanceRegularisation.update({ where: { id }, data: { reversedAt: new Date(), reversedBy: byEmpno ?? "HR", reverseReason: why.slice(0, 300) } });
    await foldEmployeeDay(row.employeeId, row.date).catch((e) => console.error("[regularisation] undo fold failed:", e));
    // No scans that day: the record exists only because of the correction, so take its times off.
    const key = ymd(row.date);
    const [y, m, d] = key.split("-").map(Number);
    const istStart = new Date(Date.UTC(y, m - 1, d) - 5.5 * 3_600_000);
    const scans = await prisma.biometricPunch.count({ where: { employeeId: row.employeeId, punchAt: { gte: istStart, lt: new Date(istStart.getTime() + 86_400_000) } } });
    if (scans === 0) {
        for (const date of [istStart, new Date(Date.UTC(y, m - 1, d))]) {
            const rec = await prisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId: row.employeeId, date } } });
            const same = (a: Date | null, b: Date | null) => (a?.getTime() ?? null) === (b?.getTime() ?? null);
            if (rec && (rec.source === "manual" || rec.source === "mixed") && (same(rec.punchIn, row.requestedPunchIn) || row.requestedPunchIn === null)) {
                await prisma.attendanceRecord.update({ where: { id: rec.id }, data: { punchIn: null, punchOut: null, punchIn2: null, punchOut2: null, hoursWorked: null, isLate: false, isShortHours: false, isRedDay: false, penalty: "NONE", needsReview: false } });
            }
        }
    }
    await recomputePenalties([row.employeeId], monthRangeOf(istStart)).catch(() => undefined);
    await auditCorrection("Attendance correction undone", byEmpno, row, null, { undoneBecause: why });
    return { id };
}
