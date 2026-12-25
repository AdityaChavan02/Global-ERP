import { describe, it, expect } from "vitest";
import { roundYears, amount } from "../../src/services/gratuity.service";

describe("gratuity", () => {
    it("rounds years: more than half a year goes up, half or less goes down", () => {
        expect([5.4, 5.5, 5.7, 6.0, 0.5, 0.51].map(roundYears)).toEqual([5, 5, 6, 6, 0, 1]);
    });
    it("amount = gross x rounded years x days / (30 - weekly offs)", () => {
        expect(amount(26000, 6, { daysPerYear: 15, weeklyOffs: 4 })).toBe(90000);
    });
});
