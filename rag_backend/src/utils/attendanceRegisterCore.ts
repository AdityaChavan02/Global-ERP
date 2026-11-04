/**
 * Pure rules behind the monthly attendance register (the sheet HR keeps by
 * hand: one row per employee, one cell per day, then HA/PR/AB/LV/WO/PH/TD).
 *
 *   P   present            WO  weekly off (Thursday)
 *   A   absent             PH  paid holiday
 *   HA  half day           LV  approved leave (paid)
 *
 * Totals follow the existing sheet exactly:
 *   PR = P + 0.5 x HA          (pro-rata days actually worked)
 *   AB = A + 0.5 x HA          (days lost)
 *   TD = PR + WO + PH + LV + Arrears    (days payable)
 */

export type DayCode = "P" | "A" | "HA" | "WO" | "PH" | "LV" | "";

export type PenaltyKind = "NONE" | "HALF_DAY" | "FULL_DAY";

export interface DayFacts {
    /** Day falls inside the employee's joining..exit window. */
    inEmployment: boolean;
    isWeeklyOff: boolean;
    holidayName?: string | null;
    isFuture: boolean;
    /** Approved leave covers the whole day. */
    onFullLeave: boolean;
    /** Approved half-day leave. */
    onHalfLeave: boolean;
    /** The device/self-service record shows a punch-in. */
    hasPunch: boolean;
    penalty: PenaltyKind;
    /** ONSITE/REMOTE staff never touch the office device, so a missing punch is not an absence. */
    presumedPresent: boolean;
}

export interface DayCell {
    code: DayCode;
    /** For HA cells: true when the missing half is covered by approved half-day leave. */
    halfLeave?: boolean;
}

export function classifyDay(f: DayFacts): DayCell {
    if (!f.inEmployment) return { code: "" };
    // A weekly off with a punch is a day worked: it shows as present, not as WO.
    if (f.isWeeklyOff && !f.hasPunch) return { code: "WO" };
    if (f.holidayName) return { code: "PH" };
    if (f.isFuture) return { code: "" };
    if (f.onFullLeave) return { code: "LV" };
    if (f.onHalfLeave) return { code: "HA", halfLeave: true };
    if (!f.hasPunch) return f.presumedPresent ? { code: "P" } : { code: "A" };
    if (f.penalty === "FULL_DAY") return { code: "A" };
    if (f.penalty === "HALF_DAY") return { code: "HA" };
    return { code: "P" };
}

export interface RegisterTotals {
    ha: number; // number of half-day cells
    pr: number;
    ab: number;
    lv: number;
    arrears: number;
    wo: number;
    ph: number;
    td: number;
}

const r1 = (n: number) => Math.round(n * 100) / 100;

export function summariseCells(cells: DayCell[], arrears = 0): RegisterTotals {
    let p = 0, a = 0, haPlain = 0, haLeave = 0, wo = 0, ph = 0, lvFull = 0;
    for (const c of cells) {
        switch (c.code) {
            case "P": p++; break;
            case "A": a++; break;
            case "HA": if (c.halfLeave) haLeave++; else haPlain++; break;
            case "WO": wo++; break;
            case "PH": ph++; break;
            case "LV": lvFull++; break;
        }
    }
    const pr = p + 0.5 * (haPlain + haLeave);
    const ab = a + 0.5 * haPlain;
    const lv = lvFull + 0.5 * haLeave;
    const td = pr + wo + ph + lv + arrears;
    return {
        ha: haPlain + haLeave,
        pr: r1(pr),
        ab: r1(ab),
        lv: r1(lv),
        arrears: r1(arrears),
        wo,
        ph,
        td: r1(td),
    };
}

export const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Colours copied from the HR sheet (ARGB without alpha). */
export const CODE_STYLE: Record<Exclude<DayCode, "">, { fill: string; font: string; label: string }> = {
    P: { fill: "FFFFFF", font: "000000", label: "Present" },
    A: { fill: "FF0000", font: "FFFFFF", label: "Absent" },
    HA: { fill: "333399", font: "FFFFFF", label: "Half day (half present, half absent)" },
    WO: { fill: "FFFF00", font: "000000", label: "Weekly off (Thursday)" },
    PH: { fill: "FFCC00", font: "000000", label: "Paid holiday" },
    LV: { fill: "9FC5E8", font: "000000", label: "Approved leave (paid)" },
};
