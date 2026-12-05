/**
 * Paid holidays of contract workers (owner's rule, December 2026). Company staff keep the full holiday
 * calendar and their weekly off; contract workers are paid a day off only for:
 *   - Republic Day (26 January) and Independence Day (15 August)
 *   - every Diwali holiday, and a Thursday inside the Diwali break or the day just before or after it,
 *     ONLY with high attendance in the Diwali month (policy, 95%)
 * A paid holiday that is also worked earns the holiday day and the work (with its overtime).
 * Any other Thursday is paid to a contract worker only if they work it.
 */

const DAY_MS = 86_400_000;
const at = (key: string) => new Date(`${key}T00:00:00Z`).getTime();

export const isDiwaliHoliday = (name: string | null | undefined) => /diwali|deepavali/i.test(name ?? "");

export function contractorPaidHoliday(
    dayKey: string,
    isWeeklyOff: boolean,
    holidayName: string | null,
    diwaliKeys: string[],
): string | null {
    const monthDay = dayKey.slice(5);
    if (holidayName && (monthDay === "01-26" || monthDay === "08-15" || isDiwaliHoliday(holidayName))) return holidayName;
    if (!isWeeklyOff) return null;
    const day = at(dayKey);
    const near = diwaliKeys.map(at).filter((t) => Math.abs(t - day) <= 10 * DAY_MS);
    if (near.length === 0) return null;
    return day >= Math.min(...near) - DAY_MS && day <= Math.max(...near) + DAY_MS ? "Diwali break (Thursday)" : null;
}

export interface DiwaliAttendance {
    present: number;
    working: number;
    eligible: boolean;
}

/**
 * A contract worker's attendance in the Diwali month: working days are every day except Thursdays and the paid
 * holidays (only days up to today while the month is running). Diwali is paid when present on at least `minimum` of them.
 */
export function diwaliAttendance(workingKeys: string[], presentKeys: Set<string>, minimum = 0.95): DiwaliAttendance {
    const working = workingKeys.length;
    const present = workingKeys.filter((k) => presentKeys.has(k)).length;
    return { present, working, eligible: working > 0 && present / working >= minimum - 1e-9 };
}

/** True for a paid day that depends on the Diwali attendance rule (not 26 January or 15 August). */
export const needsDiwaliAttendance = (dayKey: string, paidHoliday: string) =>
    dayKey.slice(5) !== "01-26" && dayKey.slice(5) !== "08-15" && isDiwaliHoliday(paidHoliday);
