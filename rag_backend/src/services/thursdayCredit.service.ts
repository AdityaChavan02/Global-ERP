import { buildMonthlyRegister } from "./attendanceRegister.service";

/**
 * Thursday-worked credit. A weekly off that the person works is paid anyway, so it is not
 * extra pay. Within the same month, each Thursday worked can cover one absence (or the
 * absent half of a half day), so that absence nets to nothing. Credits do not carry
 * forward: a Thursday not needed this month lapses.
 */

export interface ThursdayCover {
    /** Absence days covered by Thursdays worked this month. */
    covered: number;
    /** Absence days in the month, from the register. */
    absences: number;
    /** Thursdays worked this month. */
    earned: number;
    /** Thursdays worked that were not needed (they lapse). */
    lapsed: number;
}

const CACHE_MS = 2 * 60 * 1000;
const cache = new Map<string, { at: number; result: Map<string, ThursdayCover> }>();

export async function thursdayCreditCover(
    empnos: string[],
    year: number,
    month: number,
    today: Date = new Date(),
): Promise<Map<string, ThursdayCover>> {
    const key = `${year}-${month}-${[...empnos].sort().join(",")}`;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.result;

    const reg = await buildMonthlyRegister({ year, month, empnos, today });
    const result = new Map<string, ThursdayCover>();
    for (const row of reg.rows) {
        const earned = row.cells.filter((c, i) => reg.days[i].isWeeklyOff && c.code === "P").length;
        const absences = row.totals.ab;
        const covered = Math.min(absences, earned);
        result.set(row.empNo, { covered, absences, earned, lapsed: earned - covered });
    }
    cache.set(key, { at: Date.now(), result });
    return result;
}
