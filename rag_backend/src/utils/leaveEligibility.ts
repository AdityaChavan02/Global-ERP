/**
 * Casual leave accrues from joining: 1 day for every calendar month, starting with the joining month when the
 * person joins on or before the 15th, and the next month when they join later (as on the HR leave sheet).
 */

export interface YearMonthDay {
    y: number;
    m: number; // 1-12
    d: number;
}

const monthIndex = (y: number, m: number) => y * 12 + (m - 1);

/** The last day of the month in which someone joining later than this is credited from the following month. */
export const JOINING_CUTOFF_DAY = 15;

/** Casual leave credited for one calendar month (year, month 1-12). */
export function monthlyCreditCl(joining: YearMonthDay, year: number, month: number): number {
    const firstMonth = monthIndex(joining.y, joining.m) + (joining.d > JOINING_CUTOFF_DAY ? 1 : 0);
    return monthIndex(year, month) >= firstMonth ? 1 : 0;
}

/** First day of the month leave starts accruing. */
export function eligibleFrom(joining: YearMonthDay): YearMonthDay {
    const idx = monthIndex(joining.y, joining.m) + (joining.d > JOINING_CUTOFF_DAY ? 1 : 0);
    return { y: Math.floor(idx / 12), m: (idx % 12) + 1, d: 1 };
}
