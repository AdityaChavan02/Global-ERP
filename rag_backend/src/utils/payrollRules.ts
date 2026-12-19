/** Statutory and overtime rules shared by payslip generation. Pure functions, no I/O. */

// The provident fund rule lives in one place (payroll/pfRule.ts); this re-export keeps older imports working.
export { DEFAULT_PF_POLICY, computePf } from "./payroll/pfRule";
export type { PfPolicy } from "./payroll/pfRule";

/** Overtime on a day counts only when it is more than this many minutes; then all of it counts. */
export const DEFAULT_OVERTIME_MINIMUM_MINUTES = 30;

export function countedOvertime(hours: number, minimumMinutes: number = DEFAULT_OVERTIME_MINIMUM_MINUTES): number {
    return Math.round(hours * 60) > minimumMinutes ? hours : 0;
}

export interface OvertimeInput {
    /** Policy "payroll.overtime.minimum_minutes"; 30 when not given. */
    minimumMinutes?: number;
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
    return countedOvertime(Math.max(0, Math.round((i.hoursWorked - i.thresholdHours) * 60) / 60), i.minimumMinutes);
}

/** Parses "EMP015:4,EMP008:7" into weekdays (1 Monday .. 7 Sunday) per person. */
export function parseFullOvertimeDays(raw: unknown): Map<string, number> {
    const out = new Map<string, number>();
    for (const part of String(raw ?? "").split(",")) {
        const [emp, day] = part.split(":").map((x) => x.trim());
        const n = Number(day);
        if (emp && Number.isInteger(n) && n >= 1 && n <= 7) out.set(emp, n);
    }
    return out;
}

/** 1 Monday .. 7 Sunday for the India calendar date of an instant. */
export const istWeekday = (at: Date) => new Date(at.getTime() + 5.5 * 3_600_000).getUTCDay() || 7;

export interface AfterHoursInput {
    minimumMinutes?: number;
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
    return countedOvertime(Math.max(0, Math.round((i.punchOut.getTime() - starts) / 60_000) / 60), i.minimumMinutes);
}

/** Factory-Act single rate: one day's pay spread over an 8-hour day. */
export function overtimeHourlyRate(monthlyGross: number, daysInMonth: number, hoursPerDay = 8): number {
    if (daysInMonth <= 0 || hoursPerDay <= 0) return 0;
    return monthlyGross / daysInMonth / hoursPerDay;
}
