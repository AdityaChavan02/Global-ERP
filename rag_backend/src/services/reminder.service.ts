import prisma from "../prisma/client";

export type ReminderFrequency = "ONCE" | "DAILY" | "WEEKLY" | "MONTHLY";
export type ReminderStatus = "SCHEDULED" | "FIRED" | "DONE" | "CANCELLED";
const FREQ: ReminderFrequency[] = ["ONCE", "DAILY", "WEEKLY", "MONTHLY"];

// The worker raises an in-app + email alert this far before dueAt; the client
// raises the desktop notification over the same window.
export const LEAD_MS = 5 * 60 * 1000;

export function isFrequency(v: unknown): v is ReminderFrequency {
    return FREQ.includes(v as ReminderFrequency);
}

/** Next occurrence of `from` given a recurrence, or null for ONCE. */
export function advance(from: Date, frequency: ReminderFrequency): Date | null {
    const d = new Date(from);
    switch (frequency) {
        case "DAILY": d.setDate(d.getDate() + 1); return d;
        case "WEEKLY": d.setDate(d.getDate() + 7); return d;
        case "MONTHLY": d.setMonth(d.getMonth() + 1); return d;
        default: return null;
    }
}

type Db = typeof prisma;

export interface ReminderInput {
    title: string;
    note?: string | null;
    entityType?: string | null;
    entityId?: string | null;
    dueAt: string | Date;
    frequency?: string;
}

export class ReminderService {
    static async list(db: Db, empno: string, filter: { entityType?: string; entityId?: string; status?: string } = {}) {
        return db.reminder.findMany({
            where: {
                ownerEmpno: empno,
                ...(filter.entityType ? { entityType: filter.entityType } : {}),
                ...(filter.entityId ? { entityId: filter.entityId } : {}),
                ...(filter.status ? { status: filter.status } : {}),
            },
            orderBy: [{ status: "asc" }, { nextFireAt: "asc" }],
        });
    }

    static async create(db: Db, empno: string, input: ReminderInput) {
        const due = new Date(input.dueAt);
        if (Number.isNaN(due.getTime())) throw new Error("dueAt is not a valid date");
        const frequency = isFrequency(input.frequency) ? input.frequency : "ONCE";
        return db.reminder.create({
            data: {
                ownerEmpno: empno,
                title: String(input.title).trim() || "Reminder",
                note: input.note ?? null,
                entityType: input.entityType ?? null,
                entityId: input.entityId ?? null,
                dueAt: due,
                frequency,
                status: "SCHEDULED",
                nextFireAt: due,
            },
        });
    }

    static async update(db: Db, empno: string, id: string, patch: Partial<ReminderInput> & { status?: string }) {
        const existing = await db.reminder.findFirst({ where: { id, ownerEmpno: empno } });
        if (!existing) return null;
        const data: Record<string, unknown> = {};
        if (patch.title !== undefined) data.title = String(patch.title).trim() || existing.title;
        if (patch.note !== undefined) data.note = patch.note;
        if (patch.entityType !== undefined) data.entityType = patch.entityType;
        if (patch.entityId !== undefined) data.entityId = patch.entityId;
        if (patch.frequency !== undefined && isFrequency(patch.frequency)) data.frequency = patch.frequency;
        if (patch.dueAt !== undefined) {
            const due = new Date(patch.dueAt);
            if (!Number.isNaN(due.getTime())) { data.dueAt = due; data.nextFireAt = due; data.status = "SCHEDULED"; }
        }
        if (patch.status && ["SCHEDULED", "DONE", "CANCELLED"].includes(patch.status)) data.status = patch.status;
        return db.reminder.update({ where: { id }, data });
    }

    static async remove(db: Db, empno: string, id: string) {
        const r = await db.reminder.deleteMany({ where: { id, ownerEmpno: empno } });
        return r.count > 0;
    }

    /** Snooze: push nextFireAt (and dueAt) forward by `minutes`, re-arm. */
    static async snooze(db: Db, empno: string, id: string, minutes: number) {
        const existing = await db.reminder.findFirst({ where: { id, ownerEmpno: empno } });
        if (!existing) return null;
        const base = new Date(Math.max(Date.now(), existing.dueAt.getTime()));
        const due = new Date(base.getTime() + minutes * 60 * 1000);
        return db.reminder.update({
            where: { id },
            data: { dueAt: due, nextFireAt: due, status: "SCHEDULED" },
        });
    }

    /** Reminders whose desktop notification is due now (client polls this). */
    static async imminent(db: Db, empno: string) {
        const cutoff = new Date(Date.now() + LEAD_MS);
        return db.reminder.findMany({
            where: { ownerEmpno: empno, status: { in: ["SCHEDULED", "FIRED"] }, nextFireAt: { lte: cutoff } },
            orderBy: { nextFireAt: "asc" },
        });
    }
}
