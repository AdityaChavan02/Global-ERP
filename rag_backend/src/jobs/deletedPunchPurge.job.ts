import prisma from "../prisma/client";
import { registerDailyJob } from "../services/scheduler";
import { AuditService } from "../services/audit.service";

const KEEP_MONTHS = 3;

/**
 * The product keeps a deleted person's raw terminal punches for 3 months, then removes them for good. Their attendance
 * days (what payroll was worked out from) stay. Returns the number of punches removed.
 */
export async function purgeDeletedPeoplePunches(now: Date = new Date()): Promise<number> {
    const cutoff = new Date(now);
    cutoff.setMonth(cutoff.getMonth() - KEEP_MONTHS);
    const gone = await prisma.employee.findMany({ where: { status: "EXITED", deletedAt: { not: null, lt: cutoff } }, select: { EMPNO: true } });
    if (!gone.length) return 0;
    const { count } = await prisma.biometricPunch.deleteMany({ where: { employeeId: { in: gone.map((g) => g.EMPNO) } } });
    if (count > 0) {
        await AuditService.logAction({
            action: "Removed raw punches of people deleted over 3 months ago", moduleName: "HRMS.Attendance", entityType: "BiometricPunch",
            newValue: { punchesRemoved: count, people: gone.length, deletedBefore: cutoff.toISOString() },
        } as never).catch(() => undefined);
    }
    return count;
}

export function registerDeletedPunchPurgeJob(): void {
    registerDailyJob({ name: "deleted-people-punch-purge", run: async () => { await purgeDeletedPeoplePunches(); } });
}
