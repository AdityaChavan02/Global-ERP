import { describe, it, expect } from "vitest";
import { monthlyCreditCl, eligibleFrom } from "../../src/utils/leaveEligibility";

describe("casual leave accrues from joining", () => {
    it("starts in the joining month when joined on or before the 15th", () => {
        const joined = { y: 2026, m: 7, d: 6 };
        expect(monthlyCreditCl(joined, 2026, 6)).toBe(0);
        expect(monthlyCreditCl(joined, 2026, 7)).toBe(1);
        expect(monthlyCreditCl(joined, 2026, 10)).toBe(1);
    });

    it("starts the next month when joined after the 15th", () => {
        const joined = { y: 2026, m: 7, d: 27 };
        expect(monthlyCreditCl(joined, 2026, 7)).toBe(0);
        expect(monthlyCreditCl(joined, 2026, 8)).toBe(1);
    });

    it("joining in December after the 15th starts in January", () => {
        expect(eligibleFrom({ y: 2026, m: 12, d: 20 })).toEqual({ y: 2027, m: 1, d: 1 });
        expect(monthlyCreditCl({ y: 2026, m: 12, d: 20 }, 2027, 1)).toBe(1);
    });
});
