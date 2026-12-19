import prisma from "../prisma/client";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";
import { registerDailyJob } from "../services/scheduler";
import { recomputePenalties, isMissingPunchOut } from "../services/attendancePenalty.service";
import { NotificationService } from "../services/notification.service";
import { askHeadToReview } from "../services/biometricAttendance.service";
import { markAllPayrollDirty } from "../services/payrollRefreshQueue";

/** A forgotten punch-out only becomes final when the day ends, and nothing else happens to re-judge it then. */
export async function judgeFinishedDays(now: Date = new Date(), from: Date = new Date(now.getTime() - 3 * 86_400_000)): Promise<number> {
    await tellMissedPunches(now).catch((e) => console.error("missed punch notices failed:", e));
    // A month finance has confirmed is closed and does not move.
    const months = [from, now].map((d) => ({ month: d.getMonth() + 1, year: d.getFullYear() }));
    const confirmed = await prisma.payrollConfirmation.findMany({ where: { organizationId: DEFAULT_ORG_ID, OR: months.map((m) => ({ payMonth: m.month, payYear: m.year })) }, select: { payMonth: true, payYear: true } });
    const closed = new Set(confirmed.map((c) => `${c.payYear}-${c.payMonth}`));
    const open = months.filter((m) => !closed.has(`${m.year}-${m.month}`));
    if (!open.length) return 0;
    const start = closed.has(`${months[0].year}-${months[0].month}`) ? new Date(now.getFullYear(), now.getMonth(), 1) : from;
    const people = await prisma.employee.findMany({ where: { status: "ACTIVE", deletedAt: null }, select: { EMPNO: true } });
    const { changed } = await recomputePenalties(people.map((p) => p.EMPNO), { from: start, to: now });
    if (changed) for (const m of open) await markAllPayrollDirty(m.month, m.year);
    return changed;
}

/** Yesterday's forgotten punch-outs: the person is asked to correct them and their head sees them in Decisions. Corrected days leave the list. */
async function tellMissedPunches(now: Date): Promise<void> {
    const recent = await prisma.attendanceRecord.findMany({
        where: { date: { gte: new Date(now.getTime() - 4 * 86_400_000) }, employee: { status: "ACTIVE", deletedAt: null, contractorId: null } },
        select: { id: true, employeeId: true, date: true, punchIn: true, punchOut: true, punchIn2: true, punchOut2: true },
    });
    for (const r of recent) {
        const day = new Date(r.date.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
        if (!isMissingPunchOut(r, now)) {
            await prisma.notification.updateMany({ where: { type: { in: ["punch_missing", "punch_review"] }, relatedEntityId: r.id, actionTakenAt: null, OR: [{ type: "punch_missing" }, { body: MISSED }] }, data: { actionTakenAt: now } });
            continue;
        }
        const shown = day.split("-").reverse().join("/");
        await NotificationService.send({
            recipientEmployeeId: r.employeeId, type: "punch_missing", severity: "warning", requiresAction: true,
            title: `Missed punch-out on ${shown}`, body: "No punch-out was recorded. Ask for a correction with the time you left, or the day counts as a half day.",
            relatedEntityType: "AttendanceRecord", relatedEntityId: r.id, dedupeKey: `punch-missing:${r.employeeId}:${day}`,
        }).catch(() => undefined);
        await askHeadToReview(r.employeeId, day, MISSED, r.id).catch(() => undefined);
    }
}
const MISSED = "No punch-out was recorded for this day.";

export function registerMissingPunchOutJob(): void {
    registerDailyJob({ name: "attendance-missing-punch-out", run: async () => { await judgeFinishedDays(); } });
}
