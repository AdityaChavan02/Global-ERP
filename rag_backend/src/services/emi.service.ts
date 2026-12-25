import crypto from "crypto";
import prisma from "../prisma/client";
import { PolicyConfigService } from "./policyConfig.service";

/**
 * Bank EMIs the company pays on a person's behalf and takes back from salary.
 * Everything here is off until "Advance and EMI" is switched on in Policy Configuration (feature.advance_emi.enabled).
 */
export interface EmiPlan {
    id: string; employeeId: string; lender: string; loanRef: string | null; monthlyAmount: number;
    startMonth: string; installments: number | null; active: boolean; note: string | null;
}

export const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const r2 = (n: number) => Math.round(n * 100) / 100;

export const advanceEmiEnabled = async (): Promise<boolean> => (await PolicyConfigService.get<boolean>("feature.advance_emi.enabled")) === true;

const monthIndex = (m: string) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1;

/** Pure: does this plan take an EMI in this month? Installments count from the start month. */
export function emiDueIn(plan: Pick<EmiPlan, "startMonth" | "installments" | "active" | "monthlyAmount">, month: string): number {
    if (!plan.active) return 0;
    const n = monthIndex(month) - monthIndex(plan.startMonth);
    if (n < 0) return 0;
    if (plan.installments != null && n >= plan.installments) return 0;
    return r2(plan.monthlyAmount);
}

const mapRow = (r: any): EmiPlan => ({
    id: r.id, employeeId: r.employee_id, lender: r.lender, loanRef: r.loan_ref, monthlyAmount: Number(r.monthly_amount),
    startMonth: r.start_month, installments: r.installments, active: r.active, note: r.note,
});

export async function emiPlans(empnos?: string[]): Promise<EmiPlan[]> {
    const rows = empnos
        ? await prisma.$queryRaw<any[]>`select * from hr_emi_plans where employee_id = any(${empnos}) order by start_month desc`
        : await prisma.$queryRaw<any[]>`select * from hr_emi_plans order by employee_id, start_month desc`;
    return rows.map(mapRow);
}

/** EMI to take from each person's pay in a month. Empty when the feature is off. */
export async function emiByEmpNo(empnos: string[], month: string): Promise<Record<string, number>> {
    if (!empnos.length || !(await advanceEmiEnabled())) return {};
    const out: Record<string, number> = {};
    for (const p of await emiPlans(empnos)) {
        const due = emiDueIn(p, month);
        if (due > 0) out[p.employeeId] = r2((out[p.employeeId] ?? 0) + due);
    }
    return out;
}

export async function saveEmiPlan(input: { id?: string; employeeId: string; lender: string; loanRef?: string; monthlyAmount: number; startMonth: string; installments?: number | null; active?: boolean; note?: string }): Promise<string | EmiPlan> {
    const lender = String(input.lender ?? "").trim().slice(0, 80);
    if (!input.employeeId) return "Choose the employee.";
    if (!lender) return "Enter the bank or lender.";
    if (!(Number(input.monthlyAmount) > 0)) return "Enter the monthly EMI amount.";
    if (!MONTH_RE.test(input.startMonth)) return "Choose the month the EMI starts.";
    const inst = input.installments == null || (input.installments as any) === "" ? null : Math.floor(Number(input.installments));
    if (inst != null && !(inst > 0)) return "Instalments must be a whole number above zero, or left empty.";
    const id = input.id || crypto.randomUUID();
    const loanRef = input.loanRef?.trim().slice(0, 60) || null, note = input.note?.trim().slice(0, 200) || null, active = input.active !== false;
    if (input.id) {
        await prisma.$executeRaw`update hr_emi_plans set lender=${lender}, loan_ref=${loanRef}, monthly_amount=${Number(input.monthlyAmount)}, start_month=${input.startMonth}, installments=${inst}, active=${active}, note=${note}, updated_at=now() where id=${id}`;
    } else {
        await prisma.$executeRaw`insert into hr_emi_plans (id, employee_id, lender, loan_ref, monthly_amount, start_month, installments, active, note)
            values (${id}, ${input.employeeId}, ${lender}, ${loanRef}, ${Number(input.monthlyAmount)}, ${input.startMonth}, ${inst}, ${active}, ${note})`;
    }
    return (await emiPlans()).find((p) => p.id === id)!;
}

/** What a person has paid through EMI so far, counted from the payslips. */
export async function emiPaidSoFar(empNo: string): Promise<number> {
    const rows = await prisma.$queryRaw<{ s: number | null }[]>`select sum(emi) as s from payslips where "empNo" = ${empNo}`;
    return r2(Number(rows[0]?.s ?? 0));
}
