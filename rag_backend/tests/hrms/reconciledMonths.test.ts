import { describe, expect, it } from "vitest";
import { applySheet } from "../../src/services/reconciledMonths.service";
import { runArrearsYear } from "../../src/services/arrears.service";
import { summariseCells } from "../../src/utils/attendanceRegisterCore";

describe("months tallied with HR's sheets", () => {
    it("takes the day codes and totals from the sheet", () => {
        const cells = [{ code: "HA" as const }, { code: "A" as const }];
        const out = applySheet(cells, summariseCells(cells), { days: ["P", "P"], ha: 0, pr: 2, ab: 0, lv: 0, arrears: 0, wo: 0, ph: 0, td: 2 });
        expect(out.cells.map((c) => c.code)).toEqual(["P", "P"]);
        expect(out.totals.td).toBe(2);
        expect(out.totals.ab).toBe(0);
    });
    it("uses the sheet's arrear days and never goes below zero", () => {
        const [m] = runArrearsYear([{ year: 2026, month: 11, earned: 2, absences: 5, used: 4 }]);
        expect([m.adjusted, m.closing]).toEqual([4, 0]);
    });
});
