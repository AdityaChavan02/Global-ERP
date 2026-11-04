/**
 * Casual leave eligibility. An employee is eligible only after completing one
 * year of employment. Once they complete that year, leave is credited for every
 * month served since the joining month (12 for the first anniversary), and then
 * 1 a month. Before the anniversary nothing is credited.
 */

export interface YearMonthDay {
    y: number;
    m: number; // 1-12
    d: number;
}

const monthIndex = (y: number, m: number) => y * 12 + (m - 1);

/** Casual leave credited for one calendar month (year, month 1-12). */
export function monthlyCreditCl(joining: YearMonthDay, year: number, month: number): number {
    const anniversaryMonth = monthIndex(joining.y + 1, joining.m);
    const current = monthIndex(year, month);
    if (current < anniversaryMonth) return 0;
    if (current === anniversaryMonth) return anniversaryMonth - monthIndex(joining.y, joining.m);
    return 1;
}

/** Date of the first anniversary, the day eligibility starts. */
export function eligibleFrom(joining: YearMonthDay): YearMonthDay {
    return { y: joining.y + 1, m: joining.m, d: joining.d };
}
