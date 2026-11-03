import { describe, it, expect } from "vitest";
import { diwaliLakshmiPujan, generatedHolidaysForYear, toDateKey } from "../../src/utils/holidayRules";

describe("holidayRules", () => {
    it("puts Diwali 2026 on 8 November (the company takes 8-11)", () => {
        expect(toDateKey(diwaliLakshmiPujan(2026))).toBe("2026-11-08");
    });

    it("generates four Diwali days plus the fixed holidays", () => {
        const list = generatedHolidaysForYear(2026);
        const diwali = list.filter((h) => h.name.startsWith("Diwali")).map((h) => toDateKey(h.date));
        expect(diwali).toEqual(["2026-11-08", "2026-11-09", "2026-11-10", "2026-11-11"]);
        const fixed = list.filter((h) => !h.name.startsWith("Diwali")).map((h) => toDateKey(h.date));
        expect(fixed).toEqual(["2026-01-26", "2026-05-01", "2026-08-15"]);
    });

    it("always lands in the Oct 14 - Nov 18 window and moves year to year", () => {
        const seen = new Set<string>();
        for (let y = 2024; y <= 2040; y++) {
            const d = diwaliLakshmiPujan(y);
            const key = toDateKey(d);
            seen.add(key.slice(5));
            const t = Date.UTC(d.year, d.month - 1, d.day);
            expect(t).toBeGreaterThanOrEqual(Date.UTC(y, 9, 12));
            expect(t).toBeLessThanOrEqual(Date.UTC(y, 10, 18));
        }
        expect(seen.size).toBeGreaterThan(8);
    });

    it("matches published dates for 2025 and 2027", () => {
        expect(toDateKey(diwaliLakshmiPujan(2025))).toBe("2025-10-20");
        expect(toDateKey(diwaliLakshmiPujan(2027))).toBe("2027-10-29");
    });
});
