import { describe, it, expect } from "vitest";
import { applyLongShiftFullDay } from "../../src/utils/attendancePenaltyRules";

const day = (hoursWorked: number, penalty = "HALF_DAY", isShortHours = true) => ({ hoursWorked, penalty, isShortHours });

describe("long shift: a short day counts as full", () => {
    it("forgives the first day with enough hours, once", () => {
        const d = [day(7), day(9), day(10)];
        applyLongShiftFullDay(d, 8, 1);
        expect(d.map((x) => x.penalty)).toEqual(["HALF_DAY", "NONE", "HALF_DAY"]);
    });
    it("does not give a second one when another rule already let a long day off", () => {
        const d = [day(11.3, "NONE"), day(9)];
        applyLongShiftFullDay(d, 8, 1);
        expect(d[1].penalty).toBe("HALF_DAY");
    });
});
