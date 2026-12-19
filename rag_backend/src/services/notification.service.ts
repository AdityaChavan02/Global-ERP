import { companyName } from "../config/companyName";
import { pushTo } from "./push.service";
import prisma from "../prisma/client";
import { getQuickDecider } from "./notificationActions";

// Template placeholders must never reach a person: the company name goes in their place.
/** Dates are written DD/MM/YYYY wherever a person reads them; ids and links (a date after a slash or dash) are left alone. */
export const indianDates = (s: string) => s.replace(/(?<![\w/=.:-])(20\d\d)-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])(?![\w/-])/g, "$3/$2/$1");
const cleanText = (s: string) => indianDates(String(s ?? "").replace(/{{ORGANIZATION_NAME}}/g, `${companyName}`));

export type NotificationCategory = "mentions" | "approvals" | "reminders" | "tasks" | "system";
export const NOTIFICATION_CATEGORIES: NotificationCategory[] = ["mentions", "approvals", "reminders", "tasks", "system"];

// Notification `type` -> panel category. Anything unmapped falls into "system".
const CATEGORY_FOR_TYPE: Record<string, NotificationCategory> = {
    mention: "mentions",
    channel_mention: "mentions",
    comment_mention: "mentions",
    leave_approval_pending: "approvals",
    regularisation_senior: "approvals",
    late_stay_senior: "approvals",
    arrear_head: "approvals",
    arrear_hr: "approvals",
    training_senior: "approvals",
    requisition_senior: "approvals",
    approval_update: "system",
    review_submitted: "system",
    attendance_late: "system",
    late_stay_request: "approvals",
    punch_missing: "system",
    comp_off_work_pending: "approvals",
    attendance_regularisation_pending: "approvals",
    management_reminder: "approvals",
    attendance_regularisation_decided: "system",
    grievance_submitted: "approvals",
    grievance_assigned: "approvals",
    onboarding_approval: "approvals",
    exit_clearance: "approvals",
    offer_approval: "approvals",
    offer_accepted: "system",
    jd_request: "tasks",
    jd_submitted: "system",
    recruitment_application_review: "approvals",
    recruitment_application_decided: "system",
    recruitment_final_approval: "approvals",
    agreement_signature: "approvals",
    reimbursement_pending: "approvals",
    reimbursement_decided: "system",
    hr_document_assigned: "system",
    policy_published: "approvals",
    policy_reminder: "approvals",
    pmg_project_created: "system",
    pmg_risk_added: "approvals",
    asset_health_reported: "approvals",
    reminder_due: "reminders",
    reminder_snoozed: "reminders",
    leave_reminder: "reminders",
    attendance_lateness_warning: "system",
    biometric_device_offline: "system",
    policy_changed: "system",
    birthday_today: "system",
    birthday_upcoming: "system",
    work_anniversary: "system",
    work_anniversary_upcoming: "system",
    task: "tasks",
    task_assigned: "tasks",
    task_referenced: "tasks",
    task_due: "tasks",
    checklist: "tasks",
};

export function categoryForType(type: string): NotificationCategory {
    return CATEGORY_FOR_TYPE[type] ?? "system";
}

/** Which notification types carry an approve/reject decision. */
export function isApprovalType(type: string): boolean {
    return categoryForType(type) === "approvals";
}

export type NotificationInput = {
    recipientEmployeeId: string;
    type: string;
    title: string;
    body: string;
    relatedEntityType?: string;
    relatedEntityId?: string;
    severity?: "info" | "warning" | "critical";
    requiresAction?: boolean;
    /** Caller-constructed deterministic key, e.g. `birthday:2026:EMP123`.
     * Combined with recipientEmployeeId as a DB unique constraint so a
     * scheduled-job retry can never double-send the same alert. */
    dedupeKey: string;
};

type Row = {
    id: string; type: string; title: string; body: string;
    severity: string; requiresAction: boolean;
    relatedEntityType: string | null; relatedEntityId: string | null;
    createdAt: Date; readAt: Date | null; actionTakenAt: Date | null;
};
/** category for the panel filter, plus whether the panel can offer an inline
 * Approve / Reject for this row (a decider is registered for its type). */
const withCategory = <T extends { type: string; title: string; body: string }>(n: T) => ({
    ...n,
    // Rows written before this carry the year first.
    title: cleanText(n.title),
    body: cleanText(n.body),
    category: categoryForType(n.type),
    quickDecidable: getQuickDecider(n.type) !== undefined,
});

export class NotificationService {
    static async send(input: NotificationInput) {
        try {
            const created = await prisma.notification.create({
                data: {
                    recipientEmployeeId: input.recipientEmployeeId,
                    type: input.type,
                    title: cleanText(input.title),
                    body: cleanText(input.body),
                    relatedEntityType: input.relatedEntityType,
                    relatedEntityId: input.relatedEntityId,
                    severity: input.severity ?? "info",
                    requiresAction: input.requiresAction ?? false,
                    dedupeKey: input.dedupeKey,
                },
            });
            void pushTo(input.recipientEmployeeId); // wake their phone; never blocks or fails the notification
            return created;
        } catch (error: any) {
            if (error?.code === "P2002") {
                // Unique constraint hit: already sent. Expected idempotency
                // path on a job retry, not a real failure.
                return null;
            }
            throw error;
        }
    }

    static async listForEmployee(
        empno: string,
        opts: { unreadOnly?: boolean; limit?: number; category?: NotificationCategory } = {}
    ) {
        const rows = await prisma.notification.findMany({
            where: {
                recipientEmployeeId: empno,
                deletedAt: null,
                ...(opts.unreadOnly ? { readAt: null } : {}),
            },
            orderBy: [{ requiresAction: "desc" }, { createdAt: "desc" }],
            take: opts.limit ?? 100,
        });
        const shaped = (rows as Row[]).map(withCategory);
        return opts.category ? shaped.filter((n) => n.category === opts.category) : shaped;
    }

    /** Ownership-scoped: a notification can only be marked read by its own
     * recipient, enforced in the WHERE clause, not just by caller intent. */
    static async markRead(id: string, empno: string, read = true) {
        const result = await prisma.notification.updateMany({
            where: { id, recipientEmployeeId: empno, deletedAt: null },
            data: { readAt: read ? new Date() : null },
        });
        return result.count > 0;
    }

    static async markActionTaken(id: string, empno: string) {
        const result = await prisma.notification.updateMany({
            where: { id, recipientEmployeeId: empno, deletedAt: null },
            data: { actionTakenAt: new Date(), readAt: new Date() },
        });
        return result.count > 0;
    }

    static async softDelete(id: string, empno: string) {
        const result = await prisma.notification.updateMany({
            where: { id, recipientEmployeeId: empno, deletedAt: null },
            data: { deletedAt: new Date() },
        });
        return result.count > 0;
    }

    /** Mark every unread notification read, optionally within one category. */
    static async markAllRead(empno: string, category?: NotificationCategory) {
        const unread = await prisma.notification.findMany({
            where: { recipientEmployeeId: empno, deletedAt: null, readAt: null },
            select: { id: true, type: true },
        });
        const ids = unread
            .filter((n) => !category || categoryForType(n.type) === category)
            .map((n) => n.id);
        if (!ids.length) return 0;
        const result = await prisma.notification.updateMany({
            where: { id: { in: ids } },
            data: { readAt: new Date() },
        });
        return result.count;
    }

    static async unreadCount(empno: string) {
        return prisma.notification.count({
            where: { recipientEmployeeId: empno, deletedAt: null, readAt: null },
        });
    }

    /** { total, byCategory: { mentions: n, ... } } for the panel badges. */
    static async unreadBreakdown(empno: string) {
        const rows = await prisma.notification.findMany({
            where: { recipientEmployeeId: empno, deletedAt: null, readAt: null },
            select: { type: true },
        });
        const byCategory: Record<NotificationCategory, number> = {
            mentions: 0, approvals: 0, reminders: 0, tasks: 0, system: 0,
        };
        for (const r of rows) byCategory[categoryForType(r.type)]++;
        return { total: rows.length, byCategory };
    }

    static async getOwned(id: string, empno: string) {
        return prisma.notification.findFirst({
            where: { id, recipientEmployeeId: empno, deletedAt: null },
        });
    }
}
