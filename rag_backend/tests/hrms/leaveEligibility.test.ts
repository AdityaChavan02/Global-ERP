import { describe, it, expect } from "vitest";
import { monthlyCreditCl, eligibleFrom } from "../../src/utils/leaveEligibility";

describe("casual leave eligibility", () => {
    it("credits nothing before the first anniversary", () => {
        const joined = { y: 2026, m: 7, d: 1 };
        expect(monthlyCreditCl(joined, 2026, 10)).toBe(0);
        expect(monthlyCreditCl(joined, 2027, 6)).toBe(0);
    });

    it("credits the first year's months at the anniversary, then 1 a month", () => {
        const joined = { y: 2024, m: 9, d: 8 };
        expect(monthlyCreditCl(joined, 2025, 8)).toBe(0);
        expect(monthlyCreditCl(joined, 2025, 9)).toBe(12);
        expect(monthlyCreditCl(joined, 2025, 10)).toBe(1);
        expect(monthlyCreditCl(joined, 2026, 3)).toBe(1);
    });

    it("gives the anniversary date as the start of eligibility", () => {
        expect(eligibleFrom({ y: 2025, m: 3, d: 1 })).toEqual({ y: 2026, m: 3, d: 1 });
    });
});
