/**
 * Owner's rule: a person who comes in on a day of approved leave was not on leave. That day is taken out of the leave
 * (the whole leave when it was the only day), the balance comes back, and every sheet reads it as an ordinary day.
 * Half-day leave is left alone: coming in for the other half is expected. Earlier months are left as they were paid.
 */
import prisma from "../prisma/client";

const DAY = 86_400_000;
const istDay = (d: Date): string => new Date(d.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
const midnightUtc = (key: string): Date => new Date(`${key}T00:00:00.000Z`);
const shiftDay = (key: string, by: number): string => new Date(midnightUtc(key).getTime() + by * DAY).toISOString().slice(0, 10);

/** What is left of a leave from `start` to `end` once `day` is taken out: nothing, one stretch or two. */
export function leaveWithout(start: string, end: string, day: string): { start: string; end: string }[] {
    const left: { start: string; end: string }[] = [];
    if (day > start) left.push({ start, end: shiftDay(day, -1) });
    if (day < end) left.push({ start: shiftDay(day, 1), end });
    return left;
}

export async function withdrawLeaveForWorkedDay(employeeId: string, day: string, now: Date = new Date()): Promise<boolean> {
    if (day.slice(0, 7) < istDay(now).slice(0, 7) || day > istDay(now)) return false;
    const around = await prisma.leaveApplication.findMany({
        where: { employeeId, status: "APPROVED", halfDay: false, startDate: { lte: new Date(midnightUtc(day).getTime() + DAY) }, endDate: { gte: new Date(midnightUtc(day).getTime() - DAY) } },
    });
    const leave = around.find((l) => istDay(l.startDate) <= day && istDay(l.endDate) >= day);
    if (!leave) return false;

    const left = leaveWithout(istDay(leave.startDate), istDay(leave.endDate), day);
    await prisma.$transaction(async (tx) => {
        // Only while it is still approved, so two punches folding together cannot give the day back twice.
        const claimed = await tx.leaveApplication.updateMany({
            where: { id: leave.id, status: "APPROVED", startDate: leave.startDate, endDate: leave.endDate },
            data: left.length ? { startDate: midnightUtc(left[0].start), endDate: midnightUtc(left[0].end) } : { status: "CANCELLED", decidedAt: now },
        });
        if (!claimed.count) return;
        if (left[1]) {
            await tx.leaveApplication.create({
                data: {
                    employeeId, leaveType: leave.leaveType, startDate: midnightUtc(left[1].start), endDate: midnightUtc(left[1].end),
                    reason: leave.reason, status: "APPROVED", appliedAt: leave.appliedAt, decidedAt: leave.decidedAt,
                    createdBy: leave.createdBy, organizationId: leave.organizationId,
                },
            });
        }
        if (leave.leaveType !== "UNPAID") {
            await tx.leaveBalance.updateMany({ where: { employeeId, leaveType: leave.leaveType, used: { gte: 1 } }, data: { used: { decrement: 1 } } });
        }
        if (!left.length && leave.compOffCreditId) {
            await tx.compOffCredit.updateMany({ where: { id: leave.compOffCreditId, usedInApplicationId: leave.id }, data: { status: "CREDITED", usedInApplicationId: null } });
        }
    });

    const { clearArrearsCache } = await import("./arrears.service");
    clearArrearsCache();
    const { markPayrollDirty } = await import("./payrollRefreshQueue");
    markPayrollDirty([employeeId], midnightUtc(day));
    const { NotificationService } = await import("./notification.service");
    await NotificationService.send({
        recipientEmployeeId: employeeId, type: "leave_progress",
        title: "Your leave was withdrawn because you came in",
        body: `You punched on ${day}, so that day is not counted as leave.`,
        relatedEntityType: "LeaveApplication", relatedEntityId: leave.id, dedupeKey: `leave-worked:${leave.id}:${day}`,
    }).catch(() => undefined);
    return true;
}
