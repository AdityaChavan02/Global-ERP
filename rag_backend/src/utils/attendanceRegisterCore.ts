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
 *   TD = PR + weekly offs worked (arrears) + WO + PH + LV + Arrears used    (days payable)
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
    /**
     * Half-day leave day where the working half was lost: no punch, or the person came in
     * after the second-half cut-off (13:30). They are paid only for the approved half.
     */
    lateOnHalfLeave?: boolean;
    /** The approved leave is unpaid leave: those days are loss of pay. */
    leaveUnpaid?: boolean;
}

export interface DayCell {
    code: DayCode;
    /** For HA cells: true when the missing half is covered by approved half-day leave. */
    halfLeave?: boolean;
    /** For HA cells on a half-day leave: the other half was also lost (late after 13:30 or no show). */
    lateCut?: boolean;
    /** The day is a weekly off (set by the register; used to count weekly-off days worked as arrears). */
    weeklyOffDay?: boolean;
    /** Weekly-off day worked for 6 hours or less: it is a worked day but earns no arrear. */
    shortOffDay?: boolean;
    /** Arrear earned for a weekly off worked. From Nov 2026: over 6 h = 1, over 4 h = 0.5, otherwise 0. Earlier months: undefined, which keeps the old rule (1 per full day, 0.5 per half day). */
    arrearCredit?: number;
    /** WO/PH cell that is not paid: absent on the working days either side (sandwich rule). */
    unpaidOff?: boolean;
    /** Contract worker's unworked Thursday: shown as off, neither paid nor counted as absent. */
    noPay?: boolean;
    /** Contract worker who worked a paid holiday: the day is paid as a holiday and again as a day worked. */
    holidayWorked?: boolean;
    /** Days of this cell taken as unpaid leave (1 or 0.5). Never made good from arrears or earned leave. */
    unpaidLeave?: number;
}

/** Second-half start is 13:00; arriving after this is late and the working half is cut. */
export const SECOND_HALF_LATE_MINUTES = 13 * 60 + 30;
/** With second-half leave the morning is the working half: arriving after 10:00 cuts it. */
export const SECOND_SESSION_CUTOFF = 10 * 60;

export function classifyDay(f: DayFacts): DayCell {
    if (!f.inEmployment) return { code: "" };
    // A weekly off with a punch is a day worked: it shows as present, not as WO.
    if (f.isWeeklyOff && !f.hasPunch) return { code: "WO" };
    if (f.holidayName) return { code: "PH" };
    if (f.isFuture) return { code: "" };
    if (f.leaveUnpaid && f.onFullLeave) return { code: "A", unpaidLeave: 1 };
    if (f.leaveUnpaid && f.onHalfLeave) return { code: f.hasPunch || f.presumedPresent ? "HA" : "A", unpaidLeave: 0.5 };
    if (f.onFullLeave) return { code: "LV" };
    if (f.onHalfLeave) return { code: "HA", halfLeave: true, lateCut: !!f.lateOnHalfLeave };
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
    /** Weekly offs / holidays lost because the person was absent the day before and the day after. */
    offLoss: number;
    /** Weekly-off days worked this month (1 per full day, 0.5 per half day): the month's arrears earned. */
    arrearsEarned: number;
    /** Unpaid leave days (already inside ab). */
    unpaid: number;
    /** Weekly-off days worked that earned an arrear (1 per full day, 0.5 per half day). Paid like the weekly off, not counted as days present. */
    weeklyOffWorked: number;
}

/** A worked weekly off that earned an arrear: shown and counted as an arrear, not as a present day. */
export const isArrearDay = (c: DayCell): boolean =>
    !!c.weeklyOffDay && (c.code === "P" ? (c.arrearCredit ?? 1) > 0 : c.code === "HA" && !c.halfLeave ? (c.arrearCredit ?? 0.5) > 0 : false);

/**
 * Weekly offs and holidays are paid only if the person was not absent on BOTH the working day
 * before and the working day after the run of off days (a Thursday between an absent Wednesday
 * and an absent Friday is not paid; a Diwali block likewise). Flags the cells in place.
 * Only full-day absences (A) count; days outside employment or in the future never do.
 */
export function applySandwichRule(cells: DayCell[]): void {
    let i = 0;
    while (i < cells.length) {
        if (cells[i].code !== "WO" && cells[i].code !== "PH") { i++; continue; }
        let j = i;
        while (j + 1 < cells.length && (cells[j + 1].code === "WO" || cells[j + 1].code === "PH")) j++;
        const before = i > 0 ? cells[i - 1] : null;
        const after = j + 1 < cells.length ? cells[j + 1] : null;
        if (before?.code === "A" && after?.code === "A") {
            for (let k = i; k <= j; k++) cells[k].unpaidOff = true;
        }
        i = j + 1;
    }
}

const r1 = (n: number) => Math.round(n * 100) / 100;

export function summariseCells(cells: DayCell[], arrears = 0): RegisterTotals {
    let p = 0, woWorked = 0, a = 0, haPlain = 0, haLeave = 0, haLeaveCut = 0, wo = 0, ph = 0, lvFull = 0, offLoss = 0, arrearsEarned = 0, unpaid = 0;
    for (const c of cells) {
        unpaid += c.unpaidLeave ?? 0;
        switch (c.code) {
            case "P": if (isArrearDay(c)) woWorked += 1; else p++; if (c.weeklyOffDay) arrearsEarned += c.arrearCredit ?? 1; break;
            case "A": a++; break;
            case "HA":
                if (c.halfLeave) { if (c.lateCut) haLeaveCut++; else haLeave++; }
                else { if (isArrearDay(c)) woWorked += 0.5; else haPlain++; if (c.weeklyOffDay) arrearsEarned += c.arrearCredit ?? 0.5; }
                break;
            case "WO": if (c.noPay) break; if (c.unpaidOff) offLoss++; else wo++; break;
            case "PH": if (c.noPay) break; if (c.holidayWorked) p++; if (c.unpaidOff) offLoss++; else ph++; break;
            case "LV": lvFull++; break;
        }
    }
    const pr = p + 0.5 * (haPlain + haLeave);
    const ab = a + 0.5 * haPlain + 0.5 * haLeaveCut;
    const lv = lvFull + 0.5 * haLeave + 0.5 * haLeaveCut;
    const td = pr + woWorked + wo + ph + lv + arrears;
    return {
        ha: haPlain + haLeave + haLeaveCut,
        pr: r1(pr),
        ab: r1(ab),
        lv: r1(lv),
        arrears: r1(arrears),
        wo,
        ph,
        td: r1(td),
        offLoss,
        arrearsEarned: r1(arrearsEarned),
        unpaid: r1(unpaid),
        weeklyOffWorked: r1(woWorked),
    };
}

export const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Sheet colours (RGB). Absent is the only strong colour; everything else is soft so the red stands out. */
export const CODE_STYLE: Record<Exclude<DayCode, "">, { fill: string; font: string; label: string }> = {
    P: { fill: "FFFFFF", font: "000000", label: "Present" },
    A: { fill: "FF0000", font: "FFFFFF", label: "Absent" },
    HA: { fill: "FCE4D6", font: "000000", label: "Half day (half present, half absent)" },
    WO: { fill: "FFF2CC", font: "000000", label: "Weekly off (Thursday)" },
    PH: { fill: "E2EFDA", font: "000000", label: "Paid holiday" },
    LV: { fill: "DDEBF7", font: "000000", label: "Approved leave (paid)" },
};
