/**
 * Diwali bonus rules (pure, no I/O).
 *
 * Only office employees on the company's own payroll are eligible. The bonus is
 * 8.33% of the salary earned in the financial year (April to March) up to Diwali,
 * and never more than one year's salary: someone who joined in August is paid on
 * August to Diwali only.
 */

export interface FinancialYear {
    start: Date; // 1 April
    end: Date; // 31 March
    days: number;
    label: string; // "2026-27"
}

export function financialYearOf(date: Date, startMonth = 4): FinancialYear {
    const y = date.getMonth() + 1 >= startMonth ? date.getFullYear() : date.getFullYear() - 1;
    const start = new Date(y, startMonth - 1, 1);
    const end = new Date(y + 1, startMonth - 1, 0);
    const days = Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
    return { start, end, days, label: `${y}-${String((y + 1) % 100).padStart(2, "0")}` };
}

const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

export interface BonusInput {
    annualSalary: number;
    joinDate: Date | null;
    exitDate?: Date | null;
    /** Diwali (Lakshmi Pujan) date - the end of the bonus period. */
    bonusDate: Date;
    /** 0.0833 = 8.33% */
    percent: number;
    fyStartMonth?: number;
}

export interface BonusResult {
    from: Date | null;
    to: Date;
    days: number;
    salaryForPeriod: number;
    amount: number;
    financialYear: string;
}

export function computeDiwaliBonus(i: BonusInput): BonusResult {
    const fy = financialYearOf(i.bonusDate, i.fyStartMonth ?? 4);
    const to = day(i.exitDate && i.exitDate < i.bonusDate ? i.exitDate : i.bonusDate);
    const joined = i.joinDate ? day(i.joinDate) : fy.start;
    const from = joined > fy.start ? joined : fy.start;
    if (from > to || !(i.annualSalary > 0)) {
        return { from: null, to, days: 0, salaryForPeriod: 0, amount: 0, financialYear: fy.label };
    }
    const days = Math.min(fy.days, Math.round((to.getTime() - from.getTime()) / 86400000) + 1);
    const salaryForPeriod = (i.annualSalary * days) / fy.days;
    return {
        from,
        to,
        days,
        salaryForPeriod: Math.round(salaryForPeriod),
        amount: Math.round(salaryForPeriod * i.percent),
        financialYear: fy.label,
    };
}

/** Office staff on the company's own payroll (not a contractor's labour). */
export function isBonusEligible(e: { employeeClass: string | null; contractorId: string | null; employmentType: string }): boolean {
    return (e.employeeClass ?? "OFFICE_STAFF") === "OFFICE_STAFF" && !e.contractorId && e.employmentType !== "CONTRACTOR_LABOR";
}
