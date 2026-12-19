import crypto from "crypto";
import prisma from "../prisma/client";

/**
 * A person's advance account: what was given (the monthly advance entries), what came back (recovered from the payslip
 * of the same month, or recorded here as a repayment) and what is left.
 */
export interface AdvanceLine { date: string; kind: "GIVEN" | "REPAID"; amount: number; note: string }
export interface AdvanceAccount { given: number; repaid: number; left: number; history: AdvanceLine[] }

const r2 = (n: number) => Math.round(n * 100) / 100;

export async function advanceAccounts(empnos: string[]): Promise<Map<string, AdvanceAccount>> {
    const [given, repaid] = await Promise.all([
        prisma.salaryAdvanceDeduction.findMany({ where: { employeeId: { in: empnos }, OR: [{ amount: { gt: 0 } }, { deductAmount: { gt: 0 } }] }, select: { employeeId: true, month: true, amount: true, note: true, deductFromPayslip: true, deductAmount: true } }),
        prisma.$queryRaw<{ employee_id: string; paid_on: Date; amount: number; note: string | null }[]>`
            select employee_id, paid_on, amount, note from hr_advance_repayments where employee_id = any(${empnos})`,
    ]);
    const lines = new Map<string, AdvanceLine[]>(empnos.map((e) => [e, []]));
    for (const g of given) {
        const list = lines.get(g.employeeId)!;
        if (g.amount > 0) list.push({ date: `${g.month}-01`, kind: "GIVEN", amount: g.amount, note: g.note ?? "" });
        if (g.deductFromPayslip && g.deductAmount > 0) list.push({ date: `${g.month}-28`, kind: "REPAID", amount: g.deductAmount, note: "Taken from the payslip" });
    }
    for (const p of repaid) lines.get(p.employee_id)?.push({ date: p.paid_on.toISOString().slice(0, 10), kind: "REPAID", amount: p.amount, note: p.note ?? "" });

    const out = new Map<string, AdvanceAccount>();
    for (const [empNo, list] of lines) {
        const sum = (kind: AdvanceLine["kind"]) => r2(list.filter((l) => l.kind === kind).reduce((a, l) => a + l.amount, 0));
        const g = sum("GIVEN"), p = sum("REPAID");
        out.set(empNo, { given: g, repaid: p, left: r2(g - p), history: list.sort((a, b) => b.date.localeCompare(a.date)) });
    }
    return out;
}

export const advanceAccount = async (empNo: string): Promise<AdvanceAccount> => (await advanceAccounts([empNo])).get(empNo)!;

export async function recordRepayment(empNo: string, amount: number, paidOn: string, note: string, by: string | null) {
    await prisma.$executeRaw`insert into hr_advance_repayments (id, employee_id, paid_on, amount, note, recorded_by)
        values (${crypto.randomUUID()}, ${empNo}, ${paidOn}::date, ${amount}, ${note || null}, ${by})`;
}
