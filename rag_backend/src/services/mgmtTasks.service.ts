import crypto from "crypto";
import prisma from "../prisma/client";
import { NotificationService } from "./notification.service";

/** Management task board: decisions and reviews, who they are pending with, a notes thread, and reminders. */
export const PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;
export const STATUSES = ["TODO", "DOING", "ON_HOLD", "AT_RISK", "DONE"] as const;
export const EVERY = ["NONE", "DAILY", "WEEKLY", "MONTHLY"] as const;
const COLORS = ["#2563eb", "#16a34a", "#d97706", "#9333ea", "#dc2626", "#0891b2", "#db2777", "#65a30d", "#ea580c", "#4f46e5"];
const STARTER = ["Decision", "Review", "Finance", "People", "Compliance", "Operations"];

export interface Task {
    id: string; title: string; description: string; type: string; typeColor: string; priority: string; status: string;
    dueAt: string | null; pendingWith: { empNo: string; name: string }[]; createdBy: string; createdByName: string;
    remindAt: string | null; remindEvery: string; createdAt: string; updatedAt: string; notes: number; parentId: string | null;
}
export interface TaskInput { parentId?: string | null; title?: string; description?: string; type?: string; priority?: string; status?: string; dueAt?: string | null; pendingWith?: string[]; remindAt?: string | null; remindEvery?: string }

export async function types(): Promise<{ name: string; color: string }[]> {
    let rows = await prisma.$queryRaw<{ name: string; color: string }[]>`select name, color from hr_mgmt_task_types order by created_at, name`;
    if (!rows.length) {
        for (const [i, n] of STARTER.entries()) await prisma.$executeRaw`insert into hr_mgmt_task_types (name, color) values (${n}, ${COLORS[i]}) on conflict (name) do nothing`;
        rows = await prisma.$queryRaw<{ name: string; color: string }[]>`select name, color from hr_mgmt_task_types order by created_at, name`;
    }
    return rows;
}
/** A new type gets the next colour in the set, so every type looks different. */
async function ensureType(name: string) {
    const all = await types();
    if (all.some((t) => t.name.toLowerCase() === name.toLowerCase())) return all.find((t) => t.name.toLowerCase() === name.toLowerCase())!.name;
    await prisma.$executeRaw`insert into hr_mgmt_task_types (name, color) values (${name}, ${COLORS[all.length % COLORS.length]}) on conflict (name) do nothing`;
    return name;
}

export function check(i: TaskInput, creating: boolean): string | null {
    if (creating && !i.title?.trim()) return "Give the task a title.";
    if (creating && !i.dueAt) return "Choose a due date.";
    if (i.priority && !PRIORITIES.includes(i.priority as never)) return "Priority must be low, medium, high or urgent.";
    if (i.status && !STATUSES.includes(i.status as never)) return "Status must be to do, doing, on hold, at risk or done.";
    if (i.remindEvery && !EVERY.includes(i.remindEvery as never)) return "Repeat must be none, daily, weekly or monthly.";
    for (const d of [i.dueAt, i.remindAt]) if (d && Number.isNaN(new Date(d).getTime())) return "A date or time is not valid.";
    return null;
}

export async function listTasks(viewer: string, seeAll: boolean): Promise<Task[]> {
    const rows = await prisma.$queryRaw<any[]>`
      select t.*, (select count(*)::int from hr_mgmt_task_notes n where n.task_id = t.id) as notes
      from hr_mgmt_tasks t
      where ${seeAll} or t.created_by = ${viewer} or ${viewer} = any(t.pending_with)
      order by (t.status = 'DONE'), t.due_at nulls last, t.created_at desc`;
    const [ty, emps] = await Promise.all([types(), prisma.employee.findMany({ select: { EMPNO: true, name: true } })]);
    const color = new Map(ty.map((t) => [t.name, t.color])), name = new Map(emps.map((e) => [e.EMPNO, e.name]));
    return rows.map((r) => ({
        id: r.id, title: r.title, description: r.description ?? "", type: r.type, typeColor: color.get(r.type) ?? COLORS[0], priority: r.priority, status: r.status,
        dueAt: r.due_at ? new Date(r.due_at).toISOString() : null,
        pendingWith: (r.pending_with as string[]).map((e) => ({ empNo: e, name: name.get(e) ?? e })),
        createdBy: r.created_by, createdByName: name.get(r.created_by) ?? r.created_by,
        remindAt: r.remind_at ? new Date(r.remind_at).toISOString() : null, remindEvery: r.remind_every,
        createdAt: new Date(r.created_at).toISOString(), updatedAt: new Date(r.updated_at).toISOString(), notes: r.notes, parentId: r.parent_id ?? null,
    }));
}

async function tell(task: { id: string; title: string }, to: string[], title: string, body: string, key: string, by?: string) {
    await Promise.all([...new Set(to)].filter((e) => e && e !== by).map((e) => NotificationService.send({
        recipientEmployeeId: e, type: "mgmt_task", title, body, relatedEntityType: "MgmtTask", relatedEntityId: task.id, requiresAction: true, dedupeKey: `${key}:${e}`,
    }).catch(() => null)));
}

export async function createTask(by: string, i: TaskInput): Promise<string> {
    const id = crypto.randomUUID();
    const type = await ensureType((i.type ?? "Decision").trim().slice(0, 40) || "Decision");
    const pending = [...new Set(i.pendingWith ?? [])];
    await prisma.$executeRaw`insert into hr_mgmt_tasks (id, parent_id, title, description, type, priority, status, due_at, pending_with, created_by, remind_at, remind_every)
      values (${id}, ${i.parentId ?? null}, ${i.title!.trim().slice(0, 200)}, ${i.description?.trim().slice(0, 4000) ?? null}, ${type}, ${i.priority ?? "MEDIUM"}, ${i.status ?? "TODO"},
      ${i.dueAt ? new Date(i.dueAt) : null}, ${pending}::text[], ${by}, ${i.remindAt ? new Date(i.remindAt) : null}, ${i.remindEvery ?? "NONE"})`;
    await tell({ id, title: i.title! }, pending, `Pending with you: ${i.title!.trim()}`, "A task needs your decision or review.", `mgmt-new:${id}`, by);
    return id;
}

export async function updateTask(id: string, by: string, i: TaskInput): Promise<boolean> {
    const cur = (await prisma.$queryRaw<any[]>`select * from hr_mgmt_tasks where id = ${id}`)[0];
    if (!cur) return false;
    const type = i.type ? await ensureType(i.type.trim().slice(0, 40)) : cur.type;
    const pending: string[] = i.pendingWith ? [...new Set(i.pendingWith)] : cur.pending_with;
    const status = i.status ?? cur.status;
    const dueAt = i.dueAt === undefined ? cur.due_at : i.dueAt ? new Date(i.dueAt) : null;
    const remindAt = i.remindAt === undefined ? cur.remind_at : i.remindAt ? new Date(i.remindAt) : null;
    await prisma.$executeRaw`update hr_mgmt_tasks set title = ${i.title?.trim().slice(0, 200) ?? cur.title}, description = ${i.description === undefined ? cur.description : i.description.trim().slice(0, 4000)},
      type = ${type}, priority = ${i.priority ?? cur.priority}, status = ${status}, due_at = ${dueAt}, pending_with = ${pending}::text[], remind_at = ${remindAt},
      remind_every = ${i.remindEvery ?? cur.remind_every}, updated_at = now(), updated_by = ${by}, closed_at = ${status === "DONE" ? (cur.closed_at ?? new Date()) : null}, closed_by = ${status === "DONE" ? (cur.closed_by ?? by) : null} where id = ${id}`;
    const added = pending.filter((e) => !(cur.pending_with as string[]).includes(e));
    await tell({ id, title: cur.title }, added, `Pending with you: ${cur.title}`, "A task was passed to you.", `mgmt-tag:${id}:${Date.now()}`, by);
    return true;
}

export async function deleteTask(id: string) { await prisma.$executeRaw`delete from hr_mgmt_tasks where id = ${id} or parent_id = ${id}`; }

export async function canSee(id: string, viewer: string, seeAll: boolean): Promise<boolean> {
    if (seeAll) return true;
    const r = await prisma.$queryRaw<{ n: number }[]>`select count(*)::int n from hr_mgmt_tasks where id = ${id} and (created_by = ${viewer} or ${viewer} = any(pending_with))`;
    return r[0].n > 0;
}

export interface Note { id: string; author: string; authorName: string; body: string; createdAt: string }
export async function notes(taskId: string): Promise<Note[]> {
    const rows = await prisma.$queryRaw<any[]>`select n.id, n.author, n.body, n.created_at, e."name" as author_name from hr_mgmt_task_notes n left join "Employee" e on e."EMPNO" = n.author where n.task_id = ${taskId} order by n.created_at`;
    return rows.map((r) => ({ id: r.id, author: r.author, authorName: r.author_name ?? r.author, body: r.body, createdAt: new Date(r.created_at).toISOString() }));
}
export async function addNote(taskId: string, by: string, body: string) {
    await prisma.$executeRaw`insert into hr_mgmt_task_notes (id, task_id, author, body) values (${crypto.randomUUID()}, ${taskId}, ${by}, ${body.trim().slice(0, 4000)})`;
    const t = (await prisma.$queryRaw<any[]>`select title, created_by, pending_with from hr_mgmt_tasks where id = ${taskId}`)[0];
    if (t) await tell({ id: taskId, title: t.title }, [t.created_by, ...t.pending_with], `New note on: ${t.title}`, body.trim().slice(0, 140), `mgmt-note:${taskId}:${Date.now()}`, by);
}

const STEP: Record<string, number> = { DAILY: 1, WEEKLY: 7, MONTHLY: 30 };
/** Sends the reminders that are due, then moves the next one on (or clears it when it does not repeat). */
export async function runReminders(now = new Date()): Promise<number> {
    const due = await prisma.$queryRaw<any[]>`select id, title, created_by, pending_with, remind_at, remind_every from hr_mgmt_tasks where status <> 'DONE' and remind_at is not null and remind_at <= ${now}`;
    for (const t of due) {
        await tell({ id: t.id, title: t.title }, [t.created_by, ...t.pending_with], `Reminder: ${t.title}`, "This task is still open.", `mgmt-remind:${t.id}:${new Date(t.remind_at).getTime()}`);
        let next: Date | null = null;
        if (STEP[t.remind_every]) { next = new Date(t.remind_at); while (next <= now) next = new Date(next.getTime() + STEP[t.remind_every] * 86_400_000); }
        await prisma.$executeRaw`update hr_mgmt_tasks set remind_at = ${next} where id = ${t.id}`;
    }
    return due.length;
}
