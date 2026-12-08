import prisma from "../prisma/client";
import { buildMonthlyRegister } from "./attendanceRegister.service";

/**
 * Performance score, 0 to 100, per person per month. A fixed formula anyone can check; there is no AI,
 * no hidden input and nothing learned. It is advisory: it never changes pay, attendance or discipline by
 * itself, a person (HR or senior management) decides what to do with it, and the employee can see their own.
 *
 *   Attendance   30%  (present + half the half-days + approved leave) / (present + half-days + leave + absent)
 *   Punctuality  25%  1 - late days / days present
 *   Full days    15%  1 - short-hours days / days present
 *   Review       30%  the department head's four ratings (quality, ownership, teamwork, initiative) averaged, x20
 *
 * If there is no review for the month the score uses only the first three parts (rescaled to 100) and is marked
 * "attendance only", so a missing review never counts as a bad review. Contract workers are not scored.
 * Score bands: 85+ Excellent, 70-84 Good, 55-69 Needs attention, below 55 Concern.
 */
export const SCORE_WEIGHTS = { attendance: 30, punctuality: 25, fullDays: 15, review: 30 } as const;
export const SCORE_FORMULA = [
    { key: "attendance", label: "Attendance", weight: SCORE_WEIGHTS.attendance, how: "Days present, half-days counted as half, approved leave counted as present, against days absent." },
    { key: "punctuality", label: "Punctuality", weight: SCORE_WEIGHTS.punctuality, how: "Share of days present that were not late." },
    { key: "fullDays", label: "Full days", weight: SCORE_WEIGHTS.fullDays, how: "Share of days present that met the minimum hours." },
    { key: "review", label: "Department head review", weight: SCORE_WEIGHTS.review, how: "Average of the four ratings out of 5, times 20. Left out (and the rest rescaled) when there is no review." },
];

export type ScoreBand = "Excellent" | "Good" | "Needs attention" | "Concern";
export const bandOf = (score: number): ScoreBand => (score >= 85 ? "Excellent" : score >= 70 ? "Good" : score >= 55 ? "Needs attention" : "Concern");

export interface PerformanceRow {
    empNo: string;
    name: string;
    department: string;
    designation: string;
    score: number | null;
    band: ScoreBand | null;
    basis: "full" | "attendance only" | "too early" | "no punches";
    components: { attendance: number | null; punctuality: number | null; fullDays: number | null; review: number | null };
    facts: { present: number; absent: number; halfDays: number; leave: number; late: number; shortDays: number; reviews: number };
}

const r0 = (n: number) => Math.round(n);

export async function computePerformance(period: string, empnos?: string[]): Promise<PerformanceRow[]> {
    const [y, m] = period.split("-").map(Number);
    const register = await buildMonthlyRegister({ year: y, month: m, empnos, companies: ["sukhakarta"] });
    const ids = register.rows.map((r) => r.empNo);
    if (ids.length === 0) return [];

    const from = new Date(Date.UTC(y, m - 1, 1) - 5.5 * 3_600_000);
    const to = new Date(Date.UTC(y, m, 1) - 5.5 * 3_600_000);
    const [records, reviews] = await Promise.all([
        prisma.attendanceRecord.findMany({
            where: { employeeId: { in: ids }, date: { gte: from, lt: to }, punchIn: { not: null } },
            select: { employeeId: true, isLate: true, isShortHours: true },
        }),
        prisma.performanceReview.findMany({ where: { employeeId: { in: ids }, period } }),
    ]);

    return register.rows.map((row) => {
        const mine = records.filter((r) => r.employeeId === row.empNo);
        const present = mine.length;
        const late = mine.filter((r) => r.isLate).length;
        const shortDays = mine.filter((r) => r.isShortHours).length;
        const revs = reviews.filter((r) => r.employeeId === row.empNo);
        const t = row.totals;
        const present0 = t.pr + t.weeklyOffWorked;
        const counted = present0 + t.ha + t.lv + t.ab;

        const attendance = counted > 0 ? ((present0 + t.ha * 0.5 + t.lv) / counted) * 100 : null;
        const punctuality = present > 0 ? (1 - late / present) * 100 : null;
        const fullDays = present > 0 ? (1 - shortDays / present) * 100 : null;
        const review = revs.length ? (revs.reduce((s, r) => s + (r.quality + r.ownership + r.teamwork + r.initiative) / 4, 0) / revs.length) * 20 : null;

        const parts: [number | null, number][] = [
            [attendance, SCORE_WEIGHTS.attendance], [punctuality, SCORE_WEIGHTS.punctuality],
            [fullDays, SCORE_WEIGHTS.fullDays], [review, SCORE_WEIGHTS.review],
        ];
        const usable = parts.filter(([v]) => v !== null) as [number, number][];
        const tooEarly = counted < 3;
        const noPunches = present === 0; // likely not enrolled on the device: not a performance fact, so no score
        const totalWeight = usable.reduce((s, [, w]) => s + w, 0);
        const score = !tooEarly && !noPunches && totalWeight > 0 ? r0(usable.reduce((s, [v, w]) => s + v * w, 0) / totalWeight) : null;

        return {
            empNo: row.empNo, name: row.name, department: row.department, designation: row.designation,
            score, band: score === null ? null : bandOf(score),
            basis: noPunches ? "no punches" : tooEarly ? "too early" : review === null ? "attendance only" : "full",
            components: {
                attendance: attendance === null ? null : r0(attendance), punctuality: punctuality === null ? null : r0(punctuality),
                fullDays: fullDays === null ? null : r0(fullDays), review: review === null ? null : r0(review),
            },
            facts: { present, absent: t.ab, halfDays: t.ha, leave: t.lv, late, shortDays, reviews: revs.length },
        };
    });
}
