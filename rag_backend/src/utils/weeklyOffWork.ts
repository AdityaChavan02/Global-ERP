/** From this date a worked weekly off counts only through an approved arrear request. */
export const ARREAR_REQUESTS_FROM = "2026-12-19";
/** From this date nobody is late or short of hours on a weekly off. */
export const NO_LATE_ON_WEEKLY_OFF_FROM = "2026-12-01";

/** Arrear days for the time spent: 6 hours or more is a full day, 3 hours or more is half, less is nothing. */
export function arrearDaysFor(timeIn: string, timeOut: string): { hours: number; days: number } {
    const min = (t: string) => { const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(t); return m ? +m[1] * 60 + +m[2] : NaN; };
    let span = min(timeOut) - min(timeIn);
    if (!Number.isFinite(span) || span === 0) return { hours: 0, days: 0 };
    if (span < 0) span += 24 * 60; // worked past midnight
    return { hours: Math.round((span / 60) * 100) / 100, days: span >= 360 ? 1 : span >= 180 ? 0.5 : 0 };
}
