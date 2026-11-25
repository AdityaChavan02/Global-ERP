import prisma from "../prisma/client";
import { registerDailyJob } from "../services/scheduler";
import { NotificationService } from "../services/notification.service";
import { todayKey, addDays } from "../utils/hrAccess";
import { usersHolding } from "../utils/areaAccess";

/**
 * Automatic reminders for training, run every morning with the other daily jobs (and from the "send reminders" button).
 *   1. A person: training starts within 7 days, or it ended and their part is still open.
 *   2. A person: feedback not given two days after completing a training.
 *   3. HR: a training ended a week ago but attendance / results are not filled in.
 *   4. HR: completed a month ago and the effectiveness review is still empty.
 * Every reminder carries a key, so the same reminder is never sent twice on one day (or one month for item 4).
 */

async function hrEmployeeIds(): Promise<string[]> {
    const hr = await usersHolding("recruitment", "edit");
    return [...new Set(hr.map((x) => x.employee_id).filter(Boolean) as string[])];
}

export async function sendTrainingReminders(): Promise<{ people: number; hr: number }> {
    const today = todayKey();
    const soon = addDays(today, 7);
    let people = 0, hrCount = 0;

    // 1. upcoming or overdue, for the person
    const open = await prisma.trainingAssignment.findMany({ where: { status: "ASSIGNED", training: { status: { in: ["PLANNED", "ONGOING"] } } }, include: { training: true } });
    for (const a of open) {
        const t = a.training;
        const upcoming = !!t.startDate && t.startDate >= today && t.startDate <= soon;
        const overdue = !!t.endDate && t.endDate < today;
        if (!upcoming && !overdue) continue;
        await NotificationService.send({
            recipientEmployeeId: a.employeeId, type: "training_reminder", title: overdue ? `Pending training: ${t.title}` : `Training soon: ${t.title}`,
            body: overdue ? `This training ended on ${t.endDate} and is still pending for you.` : `It starts on ${t.startDate}.`,
            relatedEntityType: "Training", relatedEntityId: t.id, dedupeKey: `remind:${a.id}:${today}`,
        }).catch(() => undefined);
        people++;
    }

    // 2. feedback missing two days after completion
    const doneSince = new Date(Date.now() - 2 * 86400000);
    const noFeedback = await prisma.trainingAssignment.findMany({ where: { status: "COMPLETED", feedbackRating: null, completedAt: { lte: doneSince } }, include: { training: { select: { id: true, title: true } } }, take: 500 });
    for (const a of noFeedback) {
        await NotificationService.send({
            recipientEmployeeId: a.employeeId, type: "training_feedback_due", title: `Please rate: ${a.training.title}`,
            body: "Tell us how useful the training was. It takes a minute and helps plan the next one.",
            relatedEntityType: "Training", relatedEntityId: a.training.id, dedupeKey: `fb:${a.id}`,
        }).catch(() => undefined);
        people++;
    }

    const hr = await hrEmployeeIds();

    // 3. ended a week ago, attendance or result still open
    const weekAgo = addDays(today, -7);
    const stale = await prisma.training.findMany({ where: { status: { in: ["PLANNED", "ONGOING"] }, endDate: { lte: weekAgo } }, include: { assignments: { where: { status: { in: ["ASSIGNED", "ATTENDED"] } }, select: { id: true } } } });
    for (const t of stale) {
        if (!t.assignments.length) continue;
        for (const id of hr) {
            await NotificationService.send({
                recipientEmployeeId: id, type: "training_followup", title: `Follow up: ${t.title}`,
                body: `It ended on ${t.endDate}. ${t.assignments.length} ${t.assignments.length === 1 ? "person has" : "people have"} no result recorded. Update attendance and results.`,
                relatedEntityType: "Training", relatedEntityId: t.id, requiresAction: true, dedupeKey: `follow:${t.id}:${id}:${today.slice(0, 7)}-${Math.floor(Number(today.slice(8, 10)) / 8)}`,
            }).catch(() => undefined);
            hrCount++;
        }
    }

    // 4. effectiveness review due a month after completion
    const monthAgo = new Date(Date.now() - 30 * 86400000);
    const toReview = await prisma.trainingAssignment.findMany({ where: { status: "COMPLETED", effectivenessNote: null, completedAt: { lte: monthAgo } }, include: { training: { select: { id: true, title: true } } }, take: 1000 });
    const perTraining = new Map<string, { title: string; n: number }>();
    for (const a of toReview) { const r = perTraining.get(a.training.id) ?? { title: a.training.title, n: 0 }; r.n++; perTraining.set(a.training.id, r); }
    for (const [tid, r] of perTraining) {
        for (const id of hr) {
            await NotificationService.send({
                recipientEmployeeId: id, type: "training_effectiveness_due", title: `Review effectiveness: ${r.title}`,
                body: `${r.n} ${r.n === 1 ? "person finished" : "people finished"} this training over a month ago. Note whether it made a difference at work.`,
                relatedEntityType: "Training", relatedEntityId: tid, dedupeKey: `eff:${tid}:${id}:${today.slice(0, 7)}`,
            }).catch(() => undefined);
            hrCount++;
        }
    }
    return { people, hr: hrCount };
}

export function registerHrFollowUpJob() {
    registerDailyJob({ name: "hr-training-reminders", run: async () => { const r = await sendTrainingReminders(); console.log(`[HrFollowUp] reminders sent: ${r.people} to people, ${r.hr} to HR`); } });
}
