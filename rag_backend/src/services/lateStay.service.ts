import prisma from "../prisma/client";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";
import { istMinutesOf } from "../utils/attendancePenaltyRules";

/**
 * Late-stay grace. Someone who stays well past their shift to finish work can ask HR to forgive a late
 * arrival the next day. HR approves it out of goodwill. If approved, the next day:
 *   - arriving up to the normal on-time limit plus the grace is not late, and
 *   - the hours needed for a full day are reduced by the same grace.
 * The grace equals the time stayed beyond the shift end (HR may approve less). Someone who stayed 5 hours
 * and comes 2 hours late is fine; the normal rules carry on from the extended limit.
 */

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
export const MIN_STAY_MINUTES = 30;

const ymd = (d: Date) => {
    const ist = new Date(d.getTime() + IST_OFFSET_MS);
    return `${ist.getUTCFullYear()}-${String(ist.getUTCMonth() + 1).padStart(2, "0")}-${String(ist.getUTCDate()).padStart(2, "0")}`;
};
const nextDay = (key: string) => {
    const d = new Date(`${key}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString().slice(0, 10);
};
const hhmm = (s: string) => { const [h, m] = s.split(":").map(Number); return h * 60 + (m || 0); };

/** Approved grace minutes for one person on one India date (0 when none). */
export async function graceMinutesFor(employeeId: string, dayKey: string): Promise<number> {
    const r = await prisma.lateStayGrace.findFirst({ where: { employeeId, appliesOn: dayKey, status: "APPROVED" }, select: { graceMinutes: true } });
    return r?.graceMinutes ?? 0;
}

/** Approved grace for many people over a set of dates, keyed `${employeeId}|${appliesOn}`. */
export async function graceMapFor(employeeIds: string[], fromKey: string, toKey: string): Promise<Map<string, number>> {
    const rows = await prisma.lateStayGrace.findMany({
        where: { employeeId: { in: employeeIds }, status: "APPROVED", appliesOn: { gte: fromKey, lte: toKey } },
        select: { employeeId: true, appliesOn: true, graceMinutes: true },
    });
    return new Map(rows.map((r) => [`${r.employeeId}|${r.appliesOn}`, r.graceMinutes]));
}

/** Where a person's shift ends (HH:mm) on a date: their own custom shift, else the office end time, else the 12-hour day shift end. */
async function shiftEndFor(employeeId: string): Promise<{ end: number; start: number }> {
    const e = await prisma.employee.findUnique({ where: { EMPNO: employeeId }, select: { employeeClass: true, customShiftStart: true, customShiftEnd: true } });
    if (e?.employeeClass === "CUSTOM" && e.customShiftStart && e.customShiftEnd) return { start: hhmm(e.customShiftStart), end: hhmm(e.customShiftEnd) };
    const org = await prisma.organization.findUnique({ where: { id: DEFAULT_ORG_ID }, select: { defaultShiftStartTime: true, defaultShiftEndTime: true } });
    if (e?.employeeClass === "OFFICE_STAFF" || !e?.employeeClass) return { start: hhmm(org?.defaultShiftStartTime ?? "09:30"), end: hhmm(org?.defaultShiftEndTime ?? "18:00") };
    return { start: 8 * 60, end: 20 * 60 };
}

/** Minutes the person stayed beyond their shift end on a date, from the last punch. */
export async function stayedMinutes(employeeId: string, workDate: string): Promise<{ minutes: number; lastOut: Date | null }> {
    const rec = await prisma.attendanceRecord.findFirst({
        where: { employeeId, date: { gte: new Date(new Date(`${workDate}T00:00:00Z`).getTime() - IST_OFFSET_MS - 12 * 3600000), lte: new Date(new Date(`${workDate}T00:00:00Z`).getTime() - IST_OFFSET_MS + 12 * 3600000) } },
        select: { punchOut: true, punchOut2: true, date: true },
    });
    const lastOut = rec?.punchOut2 ?? rec?.punchOut ?? null;
    if (!lastOut) return { minutes: 0, lastOut: null };
    const { end, start } = await shiftEndFor(employeeId);
    let outMin = istMinutesOf(lastOut) + (ymd(lastOut) > workDate ? 24 * 60 : 0);
    const endMin = end <= start ? end + 24 * 60 : end;
    return { minutes: Math.max(0, outMin - endMin), lastOut };
}

export async function requestGrace(employeeId: string, workDate: string, reason: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(workDate)) throw new Error("Choose the day you stayed late.");
    const text = reason.trim();
    if (!text) throw new Error("Write why you stayed late.");
    const today = ymd(new Date());
    if (workDate > today) throw new Error("That day has not happened yet.");
    const { minutes, lastOut } = await stayedMinutes(employeeId, workDate);
    if (!lastOut) throw new Error("There is no punch-out recorded for that day yet. Try again after the day's attendance is updated.");
    if (minutes < MIN_STAY_MINUTES) throw new Error("The records show you left within 30 minutes of your shift end, so no grace is needed.");
    const exists = await prisma.lateStayGrace.findUnique({ where: { employeeId_workDate: { employeeId, workDate } } });
    if (exists && exists.status !== "REJECTED") throw new Error(exists.status === "APPROVED" ? "This day is already approved." : "You have already sent a request for this day.");
    const data = { employeeId, workDate, appliesOn: nextDay(workDate), stayedMinutes: minutes, graceMinutes: 0, reason: text.slice(0, 1000), status: "PENDING", decidedBy: null, decidedAt: null, decisionNote: null, organizationId: DEFAULT_ORG_ID };
    return exists
        ? prisma.lateStayGrace.update({ where: { id: exists.id }, data: { ...data, requestedAt: new Date() } })
        : prisma.lateStayGrace.create({ data });
}

export async function decideGrace(id: string, decision: "APPROVED" | "REJECTED", by: string, opts: { graceMinutes?: number; note?: string } = {}) {
    const row = await prisma.lateStayGrace.findUnique({ where: { id } });
    if (!row) throw new Error("Request not found.");
    if (row.status !== "PENDING") throw new Error("This request was already decided.");
    if (row.employeeId === by) throw new Error("Someone else has to decide your own request.");
    const grace = decision === "APPROVED" ? Math.min(row.stayedMinutes, Math.max(0, Math.round(opts.graceMinutes ?? row.stayedMinutes))) : 0;
    const updated = await prisma.lateStayGrace.update({
        where: { id, status: "PENDING" },
        data: { status: decision, graceMinutes: grace, decidedBy: by, decidedAt: new Date(), decisionNote: opts.note?.trim().slice(0, 500) || null },
    });
    if (decision === "APPROVED") {
        // Re-evaluate the next day so a late mark already given is lifted.
        const { recomputePenalties } = await import("./attendancePenalty.service");
        const d = new Date(`${row.appliesOn}T12:00:00Z`);
        const { foldEmployeeDay } = await import("./biometricAttendance.service");
        await foldEmployeeDay(row.employeeId, new Date(`${row.appliesOn}T00:00:00+05:30`)).catch(() => undefined);
        await recomputePenalties([row.employeeId], { from: new Date(d.getTime() - 24 * 3600000), to: new Date(d.getTime() + 24 * 3600000) }).catch(() => undefined);
    }
    return updated;
}
