/**
 * Clean-up applied to saved attendance days before they are shown or added up.
 *  - A way out that reads earlier than the way in is the next morning (night shift), so time is never negative.
 *  - One row per person per India calendar day. Older HR corrections were saved as a second row dated
 *    UTC midnight; the row dated India midnight is the real one and the other only fills its blanks.
 */

export interface TimeRow {
    employeeId: string;
    date: Date;
    punchIn: Date | null;
    punchOut: Date | null;
    punchIn2?: Date | null;
    punchOut2?: Date | null;
    hoursWorked?: number | null;
}

const DAY_MS = 86_400_000;
const IST_MS = 5.5 * 3_600_000;

const nextMorning = (inAt: Date | null | undefined, outAt: Date | null | undefined): Date | null => {
    if (!outAt) return null;
    if (inAt && outAt < inAt && inAt.getTime() - outAt.getTime() < DAY_MS) return new Date(outAt.getTime() + DAY_MS);
    return outAt;
};

const span = (a: Date | null | undefined, b: Date | null | undefined) => (a && b && b > a ? (b.getTime() - a.getTime()) / 3_600_000 : 0);

export function fixNightTimes<T extends Omit<TimeRow, "employeeId" | "date">>(r: T): T {
    const punchOut = nextMorning(r.punchIn, r.punchOut);
    const punchOut2 = nextMorning(r.punchIn2, r.punchOut2);
    const moved = punchOut?.getTime() !== r.punchOut?.getTime() || punchOut2?.getTime() !== r.punchOut2?.getTime();
    const total = span(r.punchIn, punchOut) + span(r.punchIn2, punchOut2);
    const badHours = r.hoursWorked != null ? r.hoursWorked < 0 : total > 0;
    if (!moved && !badHours) return r;
    return { ...r, punchOut, ...(r.punchOut2 !== undefined ? { punchOut2 } : {}), hoursWorked: total > 0 ? total : null };
}

const isIndiaMidnight = (d: Date) => (d.getTime() + IST_MS) % DAY_MS === 0;

export function onePerDay<T extends TimeRow>(rows: T[]): T[] {
    const byDay = new Map<string, T[]>();
    for (const r of rows) {
        const k = `${r.employeeId}|${new Date(r.date.getTime() + IST_MS).toISOString().slice(0, 10)}`;
        byDay.set(k, [...(byDay.get(k) ?? []), r]);
    }
    return [...byDay.values()].map((same) => {
        const main = same.find((r) => isIndiaMidnight(r.date)) ?? same[0];
        const others = same.filter((r) => r !== main);
        if (others.length === 0) return fixNightTimes(main);
        const merged = {
            ...main,
            punchIn: main.punchIn ?? others.find((r) => r.punchIn)?.punchIn ?? null,
            punchOut: main.punchOut ?? others.find((r) => r.punchOut)?.punchOut ?? null,
        };
        const filled = merged.punchIn !== main.punchIn || merged.punchOut !== main.punchOut;
        return fixNightTimes(filled ? { ...merged, hoursWorked: span(merged.punchIn, merged.punchOut) || null } : main);
    });
}
