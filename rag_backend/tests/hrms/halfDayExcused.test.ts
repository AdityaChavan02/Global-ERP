import { describe, it, expect } from "vitest";
import { classifyOfficeMonth, OfficePenaltyRules } from "../../src/utils/attendancePenaltyRules";

const rules: OfficePenaltyRules = {
    nightShiftFromMinutes: 900, graceEndMinutes: 585, lateCutoffMinutes: 600, freeMinorLateDays: 3, minFullHours: 6,
    shortDayAllowance: 1, halfDayMinHours: 5.25, halfDayGraceMinutes: 30, fullDayToleranceMinutes: 15, excuseAnyHalfDay: true,
};
const day = (d: number, inUtc: string, hours: number) => ({ key: `2026-11-0${d}`, punchIn: new Date(`2026-11-0${d}T${inUtc}:00Z`), hoursWorked: hours, excluded: false, isWeeklyOff: false });

describe("owner's rules from November 2026", () => {
    it("counts 5h45 as a full day, and excuses only the first half day", () => {
        const r = classifyOfficeMonth([day(1, "04:00", 5.75), day(2, "05:30", 5), day(3, "04:00", 5)], rules);
        expect(r.get("2026-11-01")!.penalty).toBe("NONE");
        expect(r.get("2026-11-02")!.penalty).toBe("NONE");
        expect(r.get("2026-11-03")!.penalty).toBe("HALF_DAY");
    });
});
