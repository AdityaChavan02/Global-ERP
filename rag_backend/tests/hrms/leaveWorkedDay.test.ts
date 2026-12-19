import { describe, expect, it } from "vitest";
import { leaveWithout } from "../../src/services/leaveWorkedDay.service";

describe("taking a worked day out of a leave", () => {
    it("leaves nothing of a one-day leave", () => expect(leaveWithout("2026-12-11", "2026-12-11", "2026-12-11")).toEqual([]));
    it("trims either end", () => {
        expect(leaveWithout("2026-12-10", "2026-12-12", "2026-12-10")).toEqual([{ start: "2026-12-11", end: "2026-12-12" }]);
        expect(leaveWithout("2026-12-10", "2026-12-12", "2026-12-12")).toEqual([{ start: "2026-12-10", end: "2026-12-11" }]);
    });
    it("splits around a middle day", () => expect(leaveWithout("2026-12-30", "2027-01-02", "2026-12-31")).toEqual([{ start: "2026-12-30", end: "2026-12-30" }, { start: "2027-01-01", end: "2027-01-02" }]));
});
