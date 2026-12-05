import prisma from "../prisma/client";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";
import { registerDailyJob } from "../services/scheduler";
import { recomputePenalties } from "../services/attendancePenalty.service";
import { markAllPayrollDirty } from "../services/payrollRefreshQueue";

/** A forgotten punch-out only becomes final when the day ends, and nothing else happens to re-judge it then. */
export async function judgeFinishedDays(now: Date = new Date()): Promise<number> {
    const from = new Date(now.getTime() - 3 * 86_400_000);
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

export function registerMissingPunchOutJob(): void {
    registerDailyJob({ name: "attendance-missing-punch-out", run: async () => { await judgeFinishedDays(); } });
}
