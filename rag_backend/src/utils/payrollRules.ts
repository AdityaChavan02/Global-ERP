/** Statutory and overtime rules shared by payslip generation. Pure functions, no I/O. */

// The provident fund rule lives in one place (payroll/pfRule.ts); this re-export keeps older imports working.
export { DEFAULT_PF_POLICY, computePf } from "./payroll/pfRule";
export type { PfPolicy } from "./payroll/pfRule";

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
