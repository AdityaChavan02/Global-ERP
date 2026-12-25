import crypto from "crypto";
import prisma from "../prisma/client";

/**
 * A signed token only says who someone was when it was issued. Every request also asks the database whether that login
 * is still allowed in: the person has not exited, their sessions have not been ended, and their role is what it is NOW.
 * Cached for a few seconds so a busy screen does not repeat the same lookup.
 */
export interface LiveAccount {
    role: string;
    department_id: string | null;
    closed: boolean;
    mustChangePassword: boolean;
    contractWorker: boolean; // a contractor's employee: no pay or money screens
    sessionsValidFrom: number; // seconds since 1970; tokens issued before this are refused
}

const TTL = 5_000;
const cache = new Map<number, { at: number; account: LiveAccount | null }>();

export function isClosed(e: { status: string; deletedAt: Date | null; exitDate: Date | null } | null): boolean {
    if (!e) return false; // a login with no employee record (the shared Director or system login)
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    // The last working day itself still counts.
    return e.status === "EXITED" || e.deletedAt !== null || (e.exitDate !== null && e.exitDate < today);
}

export async function employmentClosed(empno: string | null | undefined): Promise<boolean> {
    if (!empno) return false;
    const e = await prisma.employee.findUnique({ where: { EMPNO: empno }, select: { status: true, deletedAt: true, exitDate: true } });
    return isClosed(e);
}

/** Pay, claims and finance addresses, which a contractor's employee may not use. */
export const MONEY_PATH = /^\/api\/(payslips?|sample-payslip|salary|gratuity|my-advance|payroll|reimbursements|net-pay|arrear|finance|attendance\/(me\/)?arrears|employee\/[^/]+\/salary)/i;

export async function isContractWorker(empno: string | null | undefined): Promise<boolean> {
    if (!empno) return false;
    const e = await prisma.employee.findUnique({ where: { EMPNO: empno }, select: { contractorId: true } });
    return !!e?.contractorId;
}

export async function liveAccount(userId: number): Promise<LiveAccount | null> {
    const hit = cache.get(userId);
    if (hit && Date.now() - hit.at < TTL) return hit.account;
    const u = await prisma.user.findUnique({
        where: { id: userId },
        select: { role: true, department_id: true, employee_id: true, sessionsValidFrom: true, mustChangePassword: true },
    });
    const account = u
        ? {
              role: String(u.role),
              department_id: u.department_id,
              closed: await employmentClosed(u.employee_id),
              mustChangePassword: u.mustChangePassword,
              contractWorker: await isContractWorker(u.employee_id),
              sessionsValidFrom: u.sessionsValidFrom ? Math.floor(u.sessionsValidFrom.getTime() / 1000) : 0,
          }
        : null;
    cache.set(userId, { at: Date.now(), account });
    return account;
}

/** Ends every signed-in session of one login: after a password change or reset, or on suspected misuse. */
export const forgetAccount = (userId: number) => cache.delete(userId);

export async function revokeSessions(userId: number): Promise<void> {
    await prisma.$transaction([
        prisma.refreshToken.deleteMany({ where: { user_id: userId } }),
        prisma.user.update({ where: { id: userId }, data: { sessionsValidFrom: new Date() } }),
    ]);
    cache.delete(userId);
}

/** Only a fingerprint of the long-lived token is stored, so a copy of the database cannot be used to sign in. */
export const hashToken = (token: string): string => crypto.createHash("sha256").update(token).digest("hex");
