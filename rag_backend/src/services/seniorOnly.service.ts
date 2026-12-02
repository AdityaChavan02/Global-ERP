import { Role } from "@prisma/client";
import prisma from "../prisma/client";
import { NotificationService } from "./notification.service";
import { findDirectors } from "./approvalWorkflow.service";
import { usersHolding } from "../utils/areaAccess";

/**
 * A department head's or manager's own requests are decided by senior management only (owner's decision, 2026-12-01).
 * HR and Finance are told what was asked and what was decided; they do not approve.
 */
const MANAGER_ROLES: Role[] = [Role.TEAM_LEADER, Role.HR, Role.SENIOR_MANAGER, Role.ADMIN];

export class SeniorOnlyError extends Error {
    constructor() { super("This request is from a manager. Only senior management can decide it."); this.name = "SeniorOnlyError"; }
}

export async function isManagerApplicant(empno: string | null | undefined): Promise<boolean> {
    if (!empno) return false;
    return !!(await prisma.user.findFirst({ where: { employee_id: empno, role: { in: MANAGER_ROLES } }, select: { id: true } }));
}

/** Which of these people are managers: one query for a list on screen. */
export async function managersAmong(empnos: string[]): Promise<Set<string>> {
    const rows = await prisma.user.findMany({ where: { employee_id: { in: empnos }, role: { in: MANAGER_ROLES } }, select: { employee_id: true } });
    return new Set(rows.map((r) => r.employee_id).filter(Boolean) as string[]);
}

export const isDirectorEmpno = async (empno: string): Promise<boolean> => (await findDirectors()).includes(empno);

type Note = { type: string; title: string; body: string; entityType: string; entityId: string; key: string };

async function send(ids: string[], n: Note, requiresAction: boolean) {
    for (const id of [...new Set(ids)].filter(Boolean)) {
        await NotificationService.send({
            recipientEmployeeId: id, type: n.type, title: n.title, body: n.body, relatedEntityType: n.entityType, relatedEntityId: n.entityId,
            requiresAction, severity: "info", dedupeKey: `${n.key}:${id}`,
        }).catch(() => undefined);
    }
}

/** Asks senior management to decide: it appears in their Decisions with Approve and Decline. */
export const askSeniors = async (n: Note, notThis?: string) => send((await findDirectors()).filter((d) => d !== notThis), n, true);

/** Tells whoever runs an area (HR, Finance) what has happened. Nothing for them to decide. */
export async function inform(area: string, n: Omit<Note, "type"> & { type?: string }, notThese: string[] = []) {
    const ids = (await usersHolding(area, "edit")).map((u) => u.employee_id).filter((id) => !notThese.includes(id));
    await send(ids, { ...n, type: n.type ?? "approval_update" }, false);
}
