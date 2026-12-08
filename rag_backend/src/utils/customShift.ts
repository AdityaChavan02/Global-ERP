/**
 * Custom shift class: HR picks the start and end time for a person. Every normal rule still applies
 * (grace, late cut-off, short day, free lates), measured from that person's own start time, so a
 * 12-hour shift starting at 08:30 is a full day only when worked until about 20:30.
 */

export interface CustomShift {
    startTime: string; // HH:mm
    endTime: string; // HH:mm
    startMinutes: number;
    crossesMidnight: boolean;
    /** Scheduled length of the shift in hours. */
    lengthHours: number;
    /** Hours that still count as a full day: the shift length less the allowed shortfall set in Policy Configuration (30 minutes: 12 h -> 11:30). */
    minDailyHours: number;
}

/** How far under the shift length a day may fall and still be a full day (Policy Configuration). Kept current by the services that judge days. */
let shortfallMinutes = 30;
export function setCustomShortfallMinutes(n: unknown): void {
    if (typeof n === "number" && Number.isFinite(n) && n >= 0) shortfallMinutes = n;
}

const HHMM = /^([01]?\d|2[0-3]):([0-5]\d)$/;

export function parseHhmm(s: string | null | undefined): number | null {
    const m = s ? HHMM.exec(s.trim()) : null;
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

export function customShiftOf(emp: { employeeClass?: string | null; customShiftStart?: string | null; customShiftEnd?: string | null }): CustomShift | null {
    if (emp.employeeClass !== "CUSTOM") return null;
    const s = parseHhmm(emp.customShiftStart);
    const e = parseHhmm(emp.customShiftEnd);
    if (s === null || e === null || s === e) return null;
    const crosses = e <= s;
    const lengthMin = crosses ? e + 24 * 60 - s : e - s;
    const pad = (n: number) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
    return {
        startTime: pad(s),
        endTime: pad(e),
        startMinutes: s,
        crossesMidnight: crosses,
        lengthHours: lengthMin / 60,
        minDailyHours: Math.max(1, (lengthMin - shortfallMinutes) / 60),
    };
}

/**
 * Minutes after midnight (India) from which an arrival on a custom DAY shift is a night shift, not a late arrival:
 * once the person's day shift is over (and never before 15:00). A shift that already crosses midnight has no such time.
 */
export function nightArrivalFrom(c: CustomShift): number {
    return c.crossesMidnight ? 24 * 60 + 1 : Math.max(15 * 60, c.startMinutes + Math.round(c.lengthHours * 60));
}
