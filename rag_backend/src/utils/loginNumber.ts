import prisma from "../prisma/client";
import { clearPin, tenDigits } from "../services/pin.service";
import { revokeSessions } from "../auth/session";

/** The number a person signs in with: the company number when it is switched on and filled in, else the personal one. */
export function loginNumberOf(e: { presentMobile?: string | null; companyMobile?: string | null; useCompanyMobile?: boolean | null }): string {
    const company = tenDigits(e.companyMobile ?? "");
    if (e.useCompanyMobile && company.length === 10) return company;
    return tenDigits(e.presentMobile ?? "");
}

/**
 * Keeps the sign-in number of this employee's login in step with Employee Master. A new number means a new phone in
 * charge of the account, so the PIN starts again and open sessions end. Returns a message when the number could not be
 * used (another login already has it); the previous number then stays in place.
 */
export async function syncLoginNumber(empNo: string): Promise<string | null> {
    const emp = await prisma.employee.findUnique({ where: { EMPNO: empNo }, select: { presentMobile: true, companyMobile: true, useCompanyMobile: true } });
    if (!emp) return null;
    const mobile = loginNumberOf(emp);
    if (mobile.length !== 10) return null;
    const users = await prisma.user.findMany({ where: { employee_id: empNo, NOT: { email: { endsWith: "@closed.invalid" } } }, select: { id: true } });
    let problem: string | null = null;
    for (const u of users) {
        const mine = await prisma.$queryRaw<{ mobile: string }[]>`select mobile from login_mobiles where user_id = ${u.id}`;
        if (mine[0]?.mobile === mobile) continue;
        const taken = await prisma.$queryRaw<{ user_id: number }[]>`select user_id from login_mobiles where mobile = ${mobile} and user_id <> ${u.id}`;
        if (taken.length) { problem = "That number is already the sign-in number of another person, so the login keeps its old number."; continue; }
        await prisma.$executeRaw`insert into login_mobiles (user_id, mobile) values (${u.id}, ${mobile}) on conflict (user_id) do update set mobile = ${mobile}, updated_at = now()`;
        if (mine[0]) { await clearPin(u.id); await revokeSessions(u.id); }
    }
    return problem;
}
