/**
 * Diwali bonus rules (pure, no I/O).
 *
 * - Only office employees on the company's own payroll are eligible.
 * - Given every year: 8.33% of the salary for the months worked, never more than 12 months.
 * - Months are whole calendar months (1st to the end of the month), counted up to the LAST
 *   day of the month BEFORE Diwali. Diwali on 8 November counts October as the last month;
 *   the 8 days of November are not included.
 * - Anyone with a full year behind them gets the full 12 months, whenever they joined;
 *   someone who joined 4 months before gets 4 months.
 * - Payable between the 10th and 15th of the Diwali month.
 * - Loss-of-pay days count: a month's salary is reduced by that month's unpaid days
 *   (lopDays / days in that month), so the bonus follows the salary actually earned.
 */

export interface BonusInput {
    /** Monthly salary (gross). */
    monthlySalary: number;
    joinDate: Date | null;
    exitDate?: Date | null;
    /** Diwali (Lakshmi Pujan) date. */
    bonusDate: Date;
    /** 0.0833 = 8.33% */
    percent: number;
    /** Most months the bonus can ever cover (12). */
    maxMonths?: number;
    /** Unpaid days per month, keyed "YYYY-MM" (from the generated payslips). */
    lossOfPay?: Record<string, { lopDays: number; totalDays: number }>;
    payFromDay?: number;
    payToDay?: number;
}

export interface BonusResult {
    /** First and last day counted; null when nothing is payable. */
    from: Date | null;
    to: Date | null;
    /** Months counted (a part-month at joining or leaving counts by days). */
    months: number;
    /** Months' worth of salary lost to unpaid days inside the period. */
    lossOfPayMonths: number;
    salaryForPeriod: number;
    amount: number;
    payableFrom: Date;
    payableTo: Date;
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Last day of the month before the one `bonusDate` falls in. */
export function bonusPeriodEnd(bonusDate: Date): Date {
    return new Date(bonusDate.getFullYear(), bonusDate.getMonth(), 0);
}

export function computeDiwaliBonus(i: BonusInput): BonusResult {
    const maxMonths = i.maxMonths ?? 12;
    const end = bonusPeriodEnd(i.bonusDate);
    const payableFrom = new Date(i.bonusDate.getFullYear(), i.bonusDate.getMonth(), i.payFromDay ?? 10);
    const payableTo = new Date(i.bonusDate.getFullYear(), i.bonusDate.getMonth(), i.payToDay ?? 15);
    const nothing: BonusResult = { from: null, to: null, months: 0, lossOfPayMonths: 0, salaryForPeriod: 0, amount: 0, payableFrom, payableTo };
    if (!(i.monthlySalary > 0)) return nothing;

    // Window: the last `maxMonths` whole months ending at `end`.
    const windowStart = new Date(end.getFullYear(), end.getMonth() - (maxMonths - 1), 1);
    const joined = i.joinDate ? startOfDay(i.joinDate) : windowStart;
    const left = i.exitDate ? startOfDay(i.exitDate) : null;
    const from = joined > windowStart ? joined : windowStart;
    const to = left && left < end ? left : end;
    if (from > to) return nothing;

    let months = 0;
    let lopMonths = 0;
    for (let c = new Date(from.getFullYear(), from.getMonth(), 1); c <= to; c = new Date(c.getFullYear(), c.getMonth() + 1, 1)) {
        const monthStart = c;
        const monthEnd = new Date(c.getFullYear(), c.getMonth() + 1, 0);
        const s = from > monthStart ? from : monthStart;
        const e = to < monthEnd ? to : monthEnd;
        const covered = Math.round((e.getTime() - s.getTime()) / 86400000) + 1;
        const share = covered / monthEnd.getDate();
        const key = `${c.getFullYear()}-${String(c.getMonth() + 1).padStart(2, "0")}`;
        const lop = i.lossOfPay?.[key];
        const lost = lop && lop.totalDays > 0 ? Math.min(1, Math.max(0, lop.lopDays / lop.totalDays)) : 0;
        months += share;
        lopMonths += share * lost;
    }
    months = Math.min(maxMonths, r2(months));
    lopMonths = r2(lopMonths);
    const salaryForPeriod = i.monthlySalary * Math.max(0, months - lopMonths);
    return { from, to, months, lossOfPayMonths: lopMonths, salaryForPeriod: Math.round(salaryForPeriod), amount: Math.round(salaryForPeriod * i.percent), payableFrom, payableTo };
}

/** Office staff on the company's own payroll (not a contractor's labour). */
export function isBonusEligible(e: { employeeClass: string | null; contractorId: string | null; employmentType: string }): boolean {
    return (e.employeeClass ?? "OFFICE_STAFF") === "OFFICE_STAFF" && !e.contractorId && e.employmentType !== "CONTRACTOR_LABOR";
}
