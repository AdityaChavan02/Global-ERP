/** Statutory and overtime rules shared by payslip generation. Pure functions, no I/O. */

export interface PfPolicy {
    /** Basic pay above this is "capped": contribution stops growing. */
    wageCeilingMonthly: number;
    /** The capped contribution, charged once basic pay is above the ceiling. */
    capMonthly: number;
    /** Share of basic pay below the ceiling (0.12 = 12%). */
    rate: number;
}

export const DEFAULT_PF_POLICY: PfPolicy = { wageCeilingMonthly: 15000, capMonthly: 1800, rate: 0.12 };

/**
 * Provident fund on a month's basic pay.
 *   basic above the ceiling  -> the fixed cap (1800 today, 3000 if HR changes it)
 *   basic at/below ceiling   -> rate x basic (12%)
 */
export function computePf(basicPay: number, policy: PfPolicy = DEFAULT_PF_POLICY): number {
    if (!Number.isFinite(basicPay) || basicPay <= 0) return 0;
    if (basicPay > policy.wageCeilingMonthly) return Math.round(policy.capMonthly);
    return Math.round(basicPay * policy.rate);
}

export interface OvertimeInput {
    eligible: boolean;
    /** Daily hours after which overtime starts (e.g. 12 or 10). */
    thresholdHours: number | null | undefined;
    hoursWorked: number | null | undefined;
}

/** Overtime hours for one day. Only flagged employees earn any. */
export function overtimeHoursForDay(i: OvertimeInput): number {
    if (!i.eligible || !i.thresholdHours || i.thresholdHours <= 0) return 0;
    if (i.hoursWorked == null || !Number.isFinite(i.hoursWorked)) return 0;
    // Overtime is kept to whole minutes (shown as H.MM).
    return Math.max(0, Math.round((i.hoursWorked - i.thresholdHours) * 60) / 60);
}

/** Factory-Act single rate: one day's pay spread over an 8-hour day. */
export function overtimeHourlyRate(monthlyGross: number, daysInMonth: number, hoursPerDay = 8): number {
    if (daysInMonth <= 0 || hoursPerDay <= 0) return 0;
    return monthlyGross / daysInMonth / hoursPerDay;
}
