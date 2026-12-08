import { describe, it, expect } from "vitest";
import { classifyOfficeMonth, OfficePenaltyDay, OfficePenaltyRules } from "../../src/utils/attendancePenaltyRules";

const baseRules: OfficePenaltyRules = {
    nightShiftFromMinutes: 15 * 60,
    graceEndMinutes: 9 * 60 + 45,
    lateCutoffMinutes: 10 * 60,
    freeMinorLateDays: 3,
    minFullHours: 6,
    shortDayAllowance: 1,
};

const rules: OfficePenaltyRules = baseRules;

/** India wall-clock "HH:mm" on a given day, as the instant the device would store. */
const ist = (day: number, hhmm: string) => {
    const [h, m] = hhmm.split(":").map(Number);
    return new Date(Date.UTC(2026, 9, day, h - 5, m - 30));
};
const key = (day: number) => `2026-10-${String(day).padStart(2, "0")}`;
const day = (d: number, arrival: string | null, hours: number | null, excluded = false, leftAt?: string): OfficePenaltyDay => ({
    key: key(d),
    punchIn: arrival ? ist(d, arrival) : null,
    punchOut: arrival && hours !== null ? (leftAt ? ist(d, leftAt) : new Date(ist(d, arrival).getTime() + hours * 3600000)) : null,
    hoursWorked: hours,
    excluded,
    isWeeklyOff: false,
});

describe("office penalty rules", () => {
    it("treats an arrival inside the grace period as on time", () => {
        const r = classifyOfficeMonth([day(2, "09:40", 8.5)], rules).get(key(2))!;
        expect(r).toEqual({ isLate: false, isShortHours: false, isRedDay: false, penalty: "NONE" });
    });

    it("allows three minor lates a month and makes the fourth a half day", () => {
        const days = [2, 3, 4, 5].map((d) => day(d, "09:50", 8.5));
        const out = classifyOfficeMonth(days, rules);
        expect(out.get(key(2))!.penalty).toBe("NONE");
        expect(out.get(key(3))!.penalty).toBe("NONE");
        expect(out.get(key(4))!.penalty).toBe("NONE");
        expect(out.get(key(5))!.penalty).toBe("HALF_DAY");
        expect(out.get(key(5))!.isLate).toBe(true);
    });

    it("(switch off) makes every arrival after 10:00 a half day, whatever the count", () => {
        const rules = { ...baseRules, freeLatesApplyAfterCutoff: false };
        const out = classifyOfficeMonth([day(2, "10:05", 8.5), day(3, "10:30", 8.5)], rules);
        expect(out.get(key(2))!.penalty).toBe("HALF_DAY");
        expect(out.get(key(3))!.penalty).toBe("HALF_DAY");
    });

    it("(switch off) does not let after-10:00 arrivals use up the free lates", () => {
        const rules = { ...baseRules, freeLatesApplyAfterCutoff: false };
        const days = [day(2, "10:20", 8.5), day(3, "09:50", 8.5), day(4, "09:50", 8.5), day(5, "09:50", 8.5)];
        const out = classifyOfficeMonth(days, rules);
        expect(out.get(key(3))!.penalty).toBe("NONE");
        expect(out.get(key(4))!.penalty).toBe("NONE");
        expect(out.get(key(5))!.penalty).toBe("NONE");
    });

    it("counts a day of 6 hours or more as a full day", () => {
        const r = classifyOfficeMonth([day(2, "09:30", 8.25)], rules).get(key(2))!;
        expect(r.isShortHours).toBe(false);
        expect(r.penalty).toBe("NONE");
    });

    it("forgives one short day a month and makes later short days half days", () => {
        const days = [day(2, "09:30", 5.5), day(3, "09:30", 5.5)];
        const out = classifyOfficeMonth(days, rules);
        expect(out.get(key(2))!.penalty).toBe("NONE");
        expect(out.get(key(2))!.isShortHours).toBe(true);
        expect(out.get(key(3))!.penalty).toBe("HALF_DAY");
    });

    it("never gives a full-day penalty to office staff", () => {
        const days = Array.from({ length: 10 }, (_, i) => day(i + 2, "10:30", 4));
        const out = classifyOfficeMonth(days, rules);
        for (const r of out.values()) expect(r.penalty).not.toBe("FULL_DAY");
    });

    it("treats a punch-in from 15:00 as a night shift, not a late arrival", () => {
        const r = classifyOfficeMonth([day(2, "18:14", 14.5)], rules).get(key(2))!;
        expect(r).toEqual({ isLate: false, isShortHours: false, isRedDay: false, penalty: "NONE" });
    });

    it("a weekly-off arrival before the cut-off is not late", () => {
        const off = { ...day(3, "09:55", 8.5), isWeeklyOff: true };
        expect(classifyOfficeMonth([off], rules).get(key(3))!.penalty).toBe("NONE");
        expect(classifyOfficeMonth([off], rules).get(key(3))!.isLate).toBe(false);
    });

    it("a weekly-off arrival after 10:00 is a half day", () => {
        const off = { ...day(3, "10:05", 8.5), isWeeklyOff: true };
        expect(classifyOfficeMonth([off], rules).get(key(3))!.penalty).toBe("HALF_DAY");
    });

    it("gives a day with no punch no penalty", () => {
        const r = classifyOfficeMonth([day(2, null, null)], rules).get(key(2))!;
        expect(r.penalty).toBe("NONE");
        expect(r.isRedDay).toBe(false);
    });

    it("skips holidays and does not count them against the allowances", () => {
        const days = [day(2, "10:30", 5, true), day(3, "09:50", 8.5), day(4, "09:50", 8.5), day(5, "09:50", 8.5)];
        const out = classifyOfficeMonth(days, rules);
        expect(out.get(key(2))!.penalty).toBe("NONE");
        expect(out.get(key(5))!.penalty).toBe("NONE");
    });

    it("keeps Gayatri-style days (arriving 09:30 to 09:49, about 8.4 hours) free of penalty", () => {
        const days = [
            day(2, "09:42", 8.45), day(3, "09:32", 8.63), day(4, "09:47", 8.32),
            day(5, "09:38", 8.42), day(6, "09:36", 8.56), day(9, "09:37", 8.48),
        ];
        const out = classifyOfficeMonth(days, rules);
        for (const d of days) expect(out.get(d.key)!.penalty).toBe("NONE");
    });
});

describe("HR rules from 2026-11-25: free lates and short leave", () => {
    it("late six times: the first three are grace, only the last three cost half a day", () => {
        const days = [2, 3, 4, 5, 6, 7].map((d) => day(d, "09:50", 8.5));
        const out = classifyOfficeMonth(days, rules);
        expect([2, 3, 4].map((d) => out.get(key(d))!.penalty)).toEqual(["NONE", "NONE", "NONE"]);
        expect([5, 6, 7].map((d) => out.get(key(d))!.penalty)).toEqual(["HALF_DAY", "HALF_DAY", "HALF_DAY"]);
        for (const d of [2, 3, 4, 5, 6, 7]) expect(out.get(key(d))!.isLate).toBe(true); // all are lates; the first three are marked free by penalty NONE
    });
    it("lates after 10:00 also use the free lates (default)", () => {
        const out = classifyOfficeMonth([day(2, "10:20", 8.5), day(3, "10:30", 8.5), day(4, "09:50", 8.5), day(5, "10:05", 8.5)], rules);
        expect([2, 3, 4].map((d) => out.get(key(d))!.penalty)).toEqual(["NONE", "NONE", "NONE"]);
        expect(out.get(key(5))!.penalty).toBe("HALF_DAY");
    });
    it("with the switch off, a late after 10:00 is a half day every time and does not use a free late", () => {
        const old = { ...rules, freeLatesApplyAfterCutoff: false };
        const out = classifyOfficeMonth([day(2, "10:05", 8.5), day(3, "10:30", 8.5), day(4, "09:50", 8.5), day(5, "09:50", 8.5), day(6, "09:50", 8.5), day(7, "09:50", 8.5)], old);
        expect(out.get(key(2))!.penalty).toBe("HALF_DAY");
        expect(out.get(key(3))!.penalty).toBe("HALF_DAY");
        expect([4, 5, 6].map((d) => out.get(key(d))!.penalty)).toEqual(["NONE", "NONE", "NONE"]);
        expect(out.get(key(7))!.penalty).toBe("HALF_DAY");
    });
    it("a short leave: left at 15:00 or later, not late after 10:00, once a month", () => {
        const out = classifyOfficeMonth([day(2, "09:30", 5.5, false, "15:00"), day(3, "09:30", 5.6, false, "15:06")], rules);
        expect(out.get(key(2))!.penalty).toBe("NONE");
        expect(out.get(key(2))!.isShortHours).toBe(true);
        expect(out.get(key(3))!.penalty).toBe("HALF_DAY"); // the second one in the month
    });
    it("leaving before 15:00 on a short day is a half day and does not use the short leave", () => {
        const out = classifyOfficeMonth([day(2, "09:30", 4.5, false, "14:00"), day(3, "09:30", 5.5, false, "15:00")], rules);
        expect(out.get(key(2))!.penalty).toBe("HALF_DAY");
        expect(out.get(key(3))!.penalty).toBe("NONE");
    });
    it("a short day after arriving later than 10:00 cannot be a short leave", () => {
        const out = classifyOfficeMonth([day(2, "10:10", 5, false, "15:10")], rules);
        expect(out.get(key(2))!.penalty).toBe("HALF_DAY");
    });
    it("a short leave is not used up on a day already cut for lateness", () => {
        const days = [2, 3, 4, 5].map((d) => day(d, "09:50", 8.5)); // fourth late is cut
        const short = day(6, "09:30", 5.5, false, "15:00");
        const out = classifyOfficeMonth([...days, short], rules);
        expect(out.get(key(5))!.penalty).toBe("HALF_DAY");
        expect(out.get(key(6))!.penalty).toBe("NONE"); // the short leave was still available
    });
    it("a missing punch-out gives no short leave", () => {
        const d = { ...day(2, "09:30", 5.5), punchOut: null };
        expect(classifyOfficeMonth([d], rules).get(key(2))!.penalty).toBe("HALF_DAY");
    });
});

describe("missing punch-out", () => {
    const rules = { nightShiftFromMinutes: 900, graceEndMinutes: 585, lateCutoffMinutes: 600, freeMinorLateDays: 3, minFullHours: 6, shortDayAllowance: 1 };
    const day = (missingPunchOut: boolean) => classifyOfficeMonth([{ key: "2026-12-01", punchIn: new Date("2026-12-01T09:30:00+05:30"), hoursWorked: null, excluded: false, isWeeklyOff: false, missingPunchOut }], rules).get("2026-12-01")!;
    it("is a half day, and nothing once the way out is there", () => {
        expect(day(true).penalty).toBe("HALF_DAY");
        expect(day(false).penalty).toBe("NONE");
    });
});

describe("half-day floor: half the shift plus an hour, 30 minutes grace (2026-12)", () => {
    // Shubham: 12 hour shift 08:30-20:30, so a half day needs 7:00.
    const r: OfficePenaltyRules = {
        nightShiftFromMinutes: 15 * 60, graceEndMinutes: 8 * 60 + 45, lateCutoffMinutes: 9 * 60 + 0,
        freeMinorLateDays: 3, minFullHours: 11.5, shortDayAllowance: 1, halfDayMinHours: 7, halfDayGraceMinutes: 30,
    };
    const d = (n: number, hours: number) => day(n, "08:30", hours);
    it("working 7:00 once a month still counts as a full day", () => {
        const out = classifyOfficeMonth([d(2, 7)], r);
        expect(out.get(key(2))!.penalty).toBe("NONE");
    });
    it("a second such day in the month is a half day", () => {
        const out = classifyOfficeMonth([d(2, 7), d(3, 7.2)], r);
        expect(out.get(key(2))!.penalty).toBe("NONE");
        expect(out.get(key(3))!.penalty).toBe("HALF_DAY");
    });
    it("30 minutes short of 7:00 is still a half day, and does not use the once-a-month day", () => {
        const out = classifyOfficeMonth([d(2, 6.5), d(3, 7)], r);
        expect(out.get(key(2))!.penalty).toBe("HALF_DAY");
        expect(out.get(key(3))!.penalty).toBe("NONE");
    });
    it("45 minutes short or more is an absent day", () => {
        const out = classifyOfficeMonth([d(2, 6.25), d(3, 3)], r);
        expect(out.get(key(2))!.penalty).toBe("FULL_DAY");
        expect(out.get(key(3))!.penalty).toBe("FULL_DAY");
    });
    it("a full 11:30 day is untouched", () => {
        expect(classifyOfficeMonth([d(2, 11.5)], r).get(key(2))!.penalty).toBe("NONE");
    });
});
