import { describe, expect, it } from "vitest";
import { wholeMonths } from "../../src/utils/monthRange";

/**
 * The free lates of a month are counted from its first day. Recalculating only part of a month started the count again,
 * so people got a fresh set of free lates (found 2026-11-29: four free lates instead of three).
 */
describe("wholeMonths", () => {
    const ist = (s: string) => new Date(`${s}+05:30`);

    it("widens a few days to the whole India month", () => {
        const r = wholeMonths({ from: ist("2026-11-25T00:00:00"), to: ist("2026-11-29T23:59:59") });
        expect(r.from.toISOString()).toBe(ist("2026-11-01T00:00:00").toISOString());
        expect(r.to.toISOString()).toBe(ist("2026-11-30T23:59:59.999").toISOString());
    });
    it("covers both months when the days cross a month end", () => {
        const r = wholeMonths({ from: ist("2026-10-31T00:00:00"), to: ist("2026-11-02T00:00:00") });
        expect(r.from.toISOString()).toBe(ist("2026-10-01T00:00:00").toISOString());
        expect(r.to.toISOString()).toBe(ist("2026-11-30T23:59:59.999").toISOString());
    });
});
