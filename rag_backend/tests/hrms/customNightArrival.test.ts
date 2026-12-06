import { describe, expect, it } from "vitest";
import { customShiftOf, nightArrivalFrom } from "../../src/utils/customShift";
import { overtimeAfterHours } from "../../src/utils/payrollRules";

const day = customShiftOf({ employeeClass: "CUSTOM", customShiftStart: "08:00", customShiftEnd: "16:00" })!;
const at = (iso: string) => new Date(`${iso}+05:30`);

describe("an evening arrival on a custom day shift is a night shift", () => {
    it("starts once the day shift is over, never before 15:00", () => {
        expect(nightArrivalFrom(day)).toBe(16 * 60);
        expect(nightArrivalFrom(customShiftOf({ employeeClass: "CUSTOM", customShiftStart: "05:00", customShiftEnd: "13:00" })!)).toBe(15 * 60);
        expect(nightArrivalFrom(customShiftOf({ employeeClass: "CUSTOM", customShiftStart: "20:00", customShiftEnd: "08:00" })!)).toBeGreaterThan(24 * 60);
    });
    it("a 12-hour night judged as a night shift earns no overtime for normal hours", () => {
        const night = { shiftStart: at("2026-10-09T20:00:00"), shiftEnd: at("2026-10-10T08:00:00") };
        expect(overtimeAfterHours({ eligible: true, thresholdHours: 12, ...night, punchOut: at("2026-10-10T08:04:00"), minimumMinutes: 30 })).toBe(0);
    });
});
