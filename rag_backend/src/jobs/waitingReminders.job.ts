import prisma from "../prisma/client";
import { registerDailyJob } from "../services/scheduler";
import { NotificationService } from "../services/notification.service";
import { todayKey, addDays } from "../utils/hrAccess";

/**
 * The morning reminders, sent only to the person concerned, once a day each:
 *   1. anything that has been waiting for their decision for more than a day (urgent after three days);
 *   2. a way in or a way out missing on the previous day, so it is corrected while it is still remembered.
 * One summary per person, not one per item, and no database work between mornings.
 */
export async function sendWaitingReminders(now = new Date()): Promise<{ waiting: number; punches: number }> {
    const day = todayKey();
    const dayAgo = new Date(now.getTime() - 86_400_000);
    let waiting = 0, punches = 0;

    const open = await prisma.notification.groupBy({
        by: ["recipientEmployeeId"],
        where: { requiresAction: true, actionTakenAt: null, deletedAt: null, createdAt: { lt: dayAgo } },
        _count: true,
        _min: { createdAt: true },
    });
    for (const o of open) {
        const days = Math.floor((now.getTime() - (o._min.createdAt ?? now).getTime()) / 86_400_000);
        const made = await NotificationService.send({
            recipientEmployeeId: o.recipientEmployeeId, type: "reminder_due", severity: days >= 3 ? "critical" : "warning",
            title: o._count === 1 ? "1 item is waiting for you" : `${o._count} items are waiting for you`,
            body: `The oldest has waited ${days} day${days === 1 ? "" : "s"}.`,
            relatedEntityType: "Inbox", relatedEntityId: "waiting", requiresAction: false, dedupeKey: `waiting:${day}`,
        }).catch(() => null);
        if (made) waiting++;
    }

    const yesterday = addDays(day, -1);
    const missing = await prisma.attendanceRecord.findMany({
        where: {
            date: { gte: new Date(`${yesterday}T00:00:00+05:30`), lt: new Date(`${day}T00:00:00+05:30`) },
            OR: [{ punchIn: null, punchOut: { not: null } }, { punchIn: { not: null }, punchOut: null }],
        },
        select: { employeeId: true, punchIn: true },
    });
    for (const m of missing) {
        const made = await NotificationService.send({
            recipientEmployeeId: m.employeeId, type: "reminder_due", severity: "warning",
            title: m.punchIn ? "No punch out yesterday" : "No punch in yesterday",
            body: "Ask for a correction if you were there.",
            relatedEntityType: "AttendanceRecord", relatedEntityId: yesterday, requiresAction: false, dedupeKey: `missing-punch:${yesterday}`,
        }).catch(() => null);
        if (made) punches++;
    }
    return { waiting, punches };
}

export function registerWaitingReminderJob() {
    registerDailyJob({ name: "waiting-reminders", run: async () => { await sendWaitingReminders(); } });
}
