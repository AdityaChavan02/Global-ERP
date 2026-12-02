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

export interface AfterHoursInput {
    eligible: boolean;
    /** The person's working day in hours: overtime cannot start before this many hours after the shift starts. */
    thresholdHours: number | null | undefined;
    /** The day's shift as moments on the clock. */
    shiftStart: Date;
    shiftEnd: Date;
    punchOut: Date | null | undefined;
}

/**
 * Overtime hours for one day: only the time after working hours. Working hours end at the shift's end, or after the
 * person's own working day (shift start + threshold) if that is later. Coming in early, or staying inside the working
 * day, earns nothing. Kept to whole minutes (shown as H.MM).
 */
export function overtimeAfterHours(i: AfterHoursInput): number {
    if (!i.eligible || !i.thresholdHours || i.thresholdHours <= 0 || !i.punchOut) return 0;
    const owned = i.shiftStart.getTime() + i.thresholdHours * 3_600_000;
    const starts = Math.max(i.shiftEnd.getTime(), owned);
    return Math.max(0, Math.round((i.punchOut.getTime() - starts) / 60_000) / 60);
}

/** Factory-Act single rate: one day's pay spread over an 8-hour day. */
export function overtimeHourlyRate(monthlyGross: number, daysInMonth: number, hoursPerDay = 8): number {
    if (daysInMonth <= 0 || hoursPerDay <= 0) return 0;
    return monthlyGross / daysInMonth / hoursPerDay;
}
