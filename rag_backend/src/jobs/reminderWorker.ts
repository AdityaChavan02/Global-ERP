import prisma from "../prisma/client";
import { sendEmail } from "../services/mailService";
import { NotificationService } from "../services/notification.service";
import { advance, LEAD_MS, ReminderFrequency } from "../services/reminder.service";

/**
 * Minute-granularity reminder worker. registerDailyJob is daily-only, so this
 * runs on its own 60s interval.
 *
 *  - SCHEDULED and within LEAD_MS of nextFireAt  -> in-app notification +
 *    email, mark FIRED.
 *  - FIRED and past dueAt  -> recompute nextFireAt from frequency (recurring)
 *    or mark DONE (one-off).
 *
 * Runs on the bypass client on purpose: a scheduled context has no request
 * identity, and the fan-out writes to another person's notification inbox.
 */

const INTERVAL_MS = 60 * 1000;
let started = false;

function reminderHtml(title: string, note: string | null, dueAt: Date): string {
    return `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#111827">
      <h2 style="color:#010073;margin:0 0 8px">Reminder</h2>
      <p style="font-size:16px;font-weight:600;margin:0 0 4px">${title}</p>
      ${note ? `<p style="margin:0 0 8px;color:#374151">${note}</p>` : ""}
      <p style="font-size:13px;color:#6b7280">Due ${dueAt.toLocaleString("en-IN")}</p>
    </div>`;
}

export async function tick(): Promise<void> {
    const now = new Date();
    const fireCutoff = new Date(now.getTime() + LEAD_MS);

    const toFire = await prisma.reminder.findMany({
        where: { status: "SCHEDULED", nextFireAt: { lte: fireCutoff } },
        take: 200,
    });

    for (const r of toFire) {
        try {
            await NotificationService.send({
                recipientEmployeeId: r.ownerEmpno,
                type: "reminder_due",
                title: r.title,
                body: r.note || `Due ${r.dueAt.toLocaleString("en-IN")}`,
                relatedEntityType: r.entityType ?? "Reminder",
                relatedEntityId: r.entityId ?? r.id,
                severity: "info",
                requiresAction: false,
                dedupeKey: `reminder:${r.id}:${r.nextFireAt.toISOString()}`,
            });

            const emp = await prisma.employee.findUnique({
                where: { EMPNO: r.ownerEmpno },
                select: { presentEmail: true, permanentEmail: true },
            });
            const to = emp?.presentEmail || emp?.permanentEmail;
            if (to) {
                await sendEmail({
                    to,
                    subject: `Reminder: ${r.title}`,
                    html: reminderHtml(r.title, r.note, r.dueAt),
                    department: "HR",
                }).catch(() => {});
            }

            await prisma.reminder.update({
                where: { id: r.id },
                data: { status: "FIRED", lastFiredAt: now },
            });
        } catch (e) {
            console.error(`[ReminderWorker] failed to fire reminder ${r.id}:`, e);
        }
    }

    // Roll recurring reminders forward; close one-off ones.
    const past = await prisma.reminder.findMany({
        where: { status: "FIRED", dueAt: { lte: now } },
        take: 200,
    });
    for (const r of past) {
        const next = advance(r.dueAt, r.frequency as ReminderFrequency);
        await prisma.reminder.update({
            where: { id: r.id },
            data: next
                ? { dueAt: next, nextFireAt: next, status: "SCHEDULED" }
                : { status: "DONE" },
        });
    }
}

export function startReminderWorker() {
    if (started) return;
    started = true;
    void tick();
    setInterval(() => void tick().catch((e) => console.error("[ReminderWorker]", e)), INTERVAL_MS);
    console.log("[ReminderWorker] started, ticks every 60s");
}
