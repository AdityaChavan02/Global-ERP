/**
 * Office-staff attendance penalties, per calendar month.
 *
 * Rules (confirmed with HR, 2026-11-04):
 *  - Arrival up to the grace end (shift start + grace, 09:45) is on time.
 *  - Arrival after the grace end and up to the cut-off (10:00) is a minor late.
 *    The first `freeMinorLateDays` minor lates in a month are free; each one
 *    after that is a half day.
 *  - Arrival after the cut-off is a half day every time, whatever the count.
 *    These do not use up the free minor lates.
 *  - A worked day of at least `minFullHours` is a full day. A shorter day is a
 *    half day, except that `shortDayAllowance` such day(s) a month are forgiven.
 *  - One penalty per day at most. Office staff never get a full-day penalty.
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
    hoursWorked: number | null;
    excluded: boolean;
    /** Weekly off (Thursday for office staff). Worked on it: late only after the cut-off, and never paid less. */
    isWeeklyOff: boolean;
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

    let minorLates = 0;
    let shortDays = 0;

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
        if (d.isWeeklyOff) {
            const late = arrival > rules.lateCutoffMinutes;
            out.set(d.key, { isLate: late, isShortHours: false, isRedDay: late, penalty: late ? "HALF_DAY" : "NONE" });
            continue;
        }

        const g = Math.max(0, d.graceMinutes ?? 0);
        const isLate = arrival > rules.graceEndMinutes + g;
        const isShortHours = d.hoursWorked !== null && d.hoursWorked < rules.minFullHours - g / 60;

        let penalty: PenaltyKind = "NONE";

        if (isLate) {
            if (arrival > rules.lateCutoffMinutes + g) {
                penalty = "HALF_DAY";
            } else {
                minorLates += 1;
                if (minorLates > rules.freeMinorLateDays) penalty = "HALF_DAY";
            }
        }

        if (isShortHours) {
            shortDays += 1;
            if (shortDays > rules.shortDayAllowance) penalty = "HALF_DAY";
        }

        out.set(d.key, { isLate, isShortHours, isRedDay: isLate || isShortHours, penalty });
    }

    return out;
}
