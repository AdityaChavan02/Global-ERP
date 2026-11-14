import { Role } from "@prisma/client";
import prisma from "../prisma/client";

/** The three levels HR assigns on the Employee Master, and the login role each one gives. */
export const LEVELS = ["Junior", "Manager", "Senior Management"] as const;
export type Level = (typeof LEVELS)[number];

/** Accepts a stored label ("Senior Management") or a form value ("SENIOR") and returns the label. */
export function levelLabel(v: unknown): Level | undefined {
    const s = String(v ?? "").trim().toUpperCase();
    if (s === "JUNIOR") return "Junior";
    if (s === "MANAGER") return "Manager";
    if (s === "SENIOR" || s === "SENIOR MANAGEMENT") return "Senior Management";
    return undefined;
}

const ROLE_FOR_LEVEL: Record<Level, Role> = {
    Junior: Role.JUNIOR,
    Manager: Role.TEAM_LEADER,
    "Senior Management": Role.MANAGEMENT,
};

// Logins that carry other privileges (HR, admin, director, system admin) are never changed by a level.
const CHANGEABLE: Role[] = [Role.JUNIOR, Role.EMPLOYEE, Role.TEAM_LEADER, Role.MANAGEMENT, Role.SENIOR_MANAGER];

/** Keeps the employee's login role in step with the level HR picked. No login, or a privileged one, is left alone. */
export async function syncLoginLevel(empNo: string, level: string | null | undefined): Promise<void> {
    const label = levelLabel(level);
    if (!label) return;
    const users = await prisma.user.findMany({ where: { employee_id: empNo }, select: { id: true, role: true } });
    for (const u of users) {
        if (!CHANGEABLE.includes(u.role)) continue;
        const want = ROLE_FOR_LEVEL[label];
        if (u.role !== want) await prisma.user.update({ where: { id: u.id }, data: { role: want } });
    }
}
