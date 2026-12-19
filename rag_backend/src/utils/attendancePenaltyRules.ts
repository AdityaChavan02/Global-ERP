import { NO_LATE_ON_WEEKLY_OFF_FROM } from "./weeklyOffWork";
/**
 * Office-staff attendance penalties, per calendar month.
 *
 * Rules (HR, updated 2026-11-25):
 *  - Arrival up to the grace end (shift start + grace, 09:45) is on time.
 *  - Every later arrival is a late. The first `freeMinorLateDays` lates in a month (3) are grace: nothing is cut.
 *    From the next late on, each one is a half day. So a person late six times pays half a day for the last three only.
 *    (With `freeLatesApplyAfterCutoff` off, an arrival after the 10:00 cut-off is a half day every time and does not
 *    use up the free lates, which was the rule until 2026-11-25.)
 *  - A worked day of at least `minFullHours` is a full day. A shorter day is a half day, except a SHORT LEAVE: the
 *    person left at or after `shortLeaveCutoffMinutes` (15:00) and was not late after the 10:00 cut-off in the
 *    morning. `shortDayAllowance` short leaves a month (1) count as a full day.
 *  - Half-day floor (2026-12): when `halfDayMinHours` is given (half the shift plus an hour), a day shorter than that by
 *    no more than `halfDayGraceMinutes` is a half day; shorter by more is an ABSENT day (FULL_DAY). A short day that
 *    reaches `halfDayMinHours` is the short leave (full day, `shortDayAllowance` times a month), otherwise a half day.
 *  - One penalty per day at most.
 *  - A finished day with a way in and no way out is a half day until HR (or anyone who may) puts the way out in.
 *
 * Days that are holidays or not yet counted are passed in as `excluded`: they
 * get no penalty and do not use up any allowance. A punch-in at or after
 * `nightShiftFromMinutes` is a night shift, not a late arrival, and gets no
 * office penalty.
 */

export type PenaltyKind = "NONE" | "HALF_DAY" | "FULL_DAY";

export interface OfficePenaltyDay {
    /** Calendar day as YYYY-MM-DD (India date). */
    key: string;
    punchIn: Date | null;
    /** Last punch-out of the day, if any (used for short leave). */
    punchOut?: Date | null;
    hoursWorked: number | null;
    excluded: boolean;
    /** Weekly off (Thursday for office staff). Worked on it: late only after the cut-off, and never paid less. */
    isWeeklyOff: boolean;
    /** The day is over and has a way in with no way out. */
    missingPunchOut?: boolean;
    /** Approved late-stay grace for this day, in minutes: lateness is measured that much later and the short-day hours are reduced by it. */
    graceMinutes?: number;
}

export interface OfficePenaltyRules {
    /** Minutes after midnight (IST) from which a punch-in is a night shift. */
    nightShiftFromMinutes: number;
    /** Minutes after midnight (IST) after which an arrival is late. */
    graceEndMinutes: number;
    /** Minutes after midnight (IST) after which every late arrival is a half day. */
    lateCutoffMinutes: number;
    freeMinorLateDays: number;
    minFullHours: number;
    shortDayAllowance: number;
    /** Lates after the cut-off also use up the free lates (default). Off: they are a half day every time. */
    freeLatesApplyAfterCutoff?: boolean;
    /** Minutes after midnight (IST): leaving at or after this on a short day is a short leave. Default 15:00. */
    shortLeaveCutoffMinutes?: number;
    /** Least hours that make a half day: half the shift plus an hour. When set, working this long is what a short leave needs. */
    halfDayMinHours?: number;
    /** A day short of `halfDayMinHours` by no more than this many minutes is still a half day. */
    halfDayGraceMinutes?: number;
    /** A day this many minutes short of a full day still counts as full. */
    fullDayToleranceMinutes?: number;
    /** Owner's rule (from Nov 2026): the month's first half day, whatever caused it, is not cut (`shortDayAllowance` of them). */
    excuseAnyHalfDay?: boolean;
    /** Switches from Policy Configuration; each rule applies unless its switch is off. */
    latePenalty?: boolean;
    shortPenalty?: boolean;
    absentFloor?: boolean;
    noLateOnWeeklyOff?: boolean;
}

export interface OfficeDayResult {
    isLate: boolean;
    isShortHours: boolean;
    isRedDay: boolean;
    penalty: PenaltyKind;
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** Minutes after midnight in India for an instant. Independent of the server's zone. */
export function istMinutesOf(instant: Date): number {
    const ist = new Date(instant.getTime() + IST_OFFSET_MS);
    return ist.getUTCHours() * 60 + ist.getUTCMinutes();
}

/** "HH:mm" to minutes after midnight. */
export function hhmmToMinutes(hhmm: string): number {
    const [h, m] = hhmm.split(":").map(Number);
    return h * 60 + m;
}

/**
 * Classify one employee's days in one month. `days` may be in any order; the
 * result is keyed by the day's `key`. Only days with a punch can be penalised.
 */
export function classifyOfficeMonth(
    days: OfficePenaltyDay[],
    rules: OfficePenaltyRules,
): Map<string, OfficeDayResult> {
    const out = new Map<string, OfficeDayResult>();
    const ordered = [...days].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));

    let lates = 0; // lates counted against the free allowance
    let shortLeaves = 0; // short leaves used this month
    const freeAfterCutoff = rules.freeLatesApplyAfterCutoff !== false;
    const shortLeaveFrom = rules.shortLeaveCutoffMinutes ?? 15 * 60;

    for (const d of ordered) {
        if (d.excluded || !d.punchIn) {
            out.set(d.key, { isLate: false, isShortHours: false, isRedDay: false, penalty: "NONE" });
            continue;
        }

        const arrival = istMinutesOf(d.punchIn);
        if (arrival >= rules.nightShiftFromMinutes) {
            out.set(d.key, { isLate: false, isShortHours: false, isRedDay: false, penalty: "NONE" });
            continue;
        }
        // No fixed hours on a weekly off: come and go at any time, so no late mark and no cut.
        if (d.isWeeklyOff && rules.noLateOnWeeklyOff !== false && d.key >= NO_LATE_ON_WEEKLY_OFF_FROM) {
            out.set(d.key, { isLate: false, isShortHours: false, isRedDay: false, penalty: "NONE" });
            continue;
        }
        if (d.isWeeklyOff) {
            const late = arrival > rules.lateCutoffMinutes && rules.latePenalty !== false;
            out.set(d.key, { isLate: late, isShortHours: false, isRedDay: late, penalty: late ? "HALF_DAY" : "NONE" });
            continue;
        }

        const g = Math.max(0, d.graceMinutes ?? 0);
        const isLate = arrival > rules.graceEndMinutes + g;
        const isShortHours = d.hoursWorked !== null && d.hoursWorked < rules.minFullHours - (g + (rules.fullDayToleranceMinutes ?? 0)) / 60;

        let penalty: PenaltyKind = "NONE";

        const afterCutoff = arrival > rules.lateCutoffMinutes + g;
        if (isLate && rules.latePenalty !== false) {
            if (afterCutoff && !freeAfterCutoff) {
                penalty = "HALF_DAY";
            } else {
                // The first lates of the month are grace; from the next one on each is a half day.
                lates += 1;
                if (lates > rules.freeMinorLateDays) penalty = "HALF_DAY";
            }
        }

        if (isShortHours && rules.shortPenalty !== false) {
            const floor = rules.halfDayMinHours;
            const worked = d.hoursWorked ?? 0;
            if (rules.absentFloor !== false && floor !== undefined && worked < floor - (rules.halfDayGraceMinutes ?? 0) / 60 - g / 60) {
                // Not even half the shift (with the grace): the day does not count.
                penalty = "FULL_DAY";
            } else if (penalty !== "NONE") { /* already a half day for lateness: no short leave is used up */ }
            else {
                // Short leave: worked the half-day time (or, without it, left at or after the cut-off) and was not late after 10:00.
                const leftAt = d.punchOut ? istMinutesOf(d.punchOut) : null;
                const reached = floor !== undefined ? worked >= floor - g / 60 : leftAt !== null && leftAt >= shortLeaveFrom;
                const qualifies = !rules.excuseAnyHalfDay && !afterCutoff && reached;
                if (qualifies && shortLeaves < rules.shortDayAllowance) shortLeaves += 1;
                else penalty = "HALF_DAY";
            }
        }

        if (rules.excuseAnyHalfDay && penalty === "HALF_DAY" && !d.missingPunchOut && shortLeaves < rules.shortDayAllowance) {
            shortLeaves += 1;
            penalty = "NONE";
        }
        if (d.missingPunchOut && penalty === "NONE") penalty = "HALF_DAY";

        out.set(d.key, { isLate, isShortHours, isRedDay: isLate || isShortHours || !!d.missingPunchOut, penalty });
    }

    return out;
}

/**
 * Staff on a long (12 hour) shift: a day with at least `minHours` worked is a full day instead of a half day,
 * `perMonth` times a month. A day of that length already let off by another rule uses the same allowance,
 * so the month never gets more than `perMonth` of them. `days` is one person's one month, in date order.
 */
export function applyLongShiftFullDay(
    days: { hoursWorked: number | null; penalty: string; isShortHours: boolean; missingPunchOut?: boolean }[],
    minHours: number,
    perMonth: number,
): void {
    const long = (d: (typeof days)[number]) => (d.hoursWorked ?? 0) >= minHours && !d.missingPunchOut;
    let used = days.filter((d) => long(d) && d.isShortHours && d.penalty === "NONE").length;
    for (const d of days) {
        if (used >= perMonth) return;
        if (d.penalty === "HALF_DAY" && long(d)) { d.penalty = "NONE"; used++; }
    }
}
