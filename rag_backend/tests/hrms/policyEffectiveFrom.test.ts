import { describe, expect, it, vi } from "vitest";

// Two confirmed months: October is closed by finance, November is not.
vi.mock("../../src/prisma/client", () => ({ default: { payrollConfirmation: { findMany: async () => [{ payMonth: 10, payYear: 2026 }] } } }));

import { classifyPolicyChange, parseEffectiveFrom, planPolicyEffects } from "../../src/services/policyChangeEffects.service";

const NOW = new Date(2026, 11, 20); // 20 December 2026

describe("the date a policy change applies from", () => {
    it("accepts a day or a month and keeps the month for the payslips", () => {
        expect(parseEffectiveFrom("2026-11-15", NOW)).toMatchObject({ month: 11, year: 2026 });
        expect(parseEffectiveFrom("2026-11", NOW)).toMatchObject({ month: 11, year: 2026 });
    });
    it("refuses nothing, junk, impossible days, the future and dates over 18 months back", () => {
        for (const bad of [undefined, "", "soon", "2026-13-01", "2026-02-31", "2027-01-01", "2024-01-01"]) expect(typeof parseEffectiveFrom(bad, NOW)).toBe("string");
    });
    it("asks for a date only when pay or attendance is touched", () => {
        expect(classifyPolicyChange(["payroll.pf.employee_percent"]).pay).toBe(true);
        expect(classifyPolicyChange(["attendance.late_grace_minutes"]).pay).toBe(true);
        expect(classifyPolicyChange(["notification.reminder_hour"]).pay).toBe(false);
    });
    it("recalculates every month from the chosen one to this one, and leaves a confirmed month out", async () => {
        const eff = parseEffectiveFrom("2026-10-05", NOW) as any;
        const plan = await planPolicyEffects(eff, false, NOW);
        expect(plan.months.map((m) => `${m.year}-${m.month}`)).toEqual(["2026-11", "2026-12"]);
        expect(plan.skipped.map((m) => `${m.year}-${m.month}`)).toEqual(["2026-10"]);
    });
    it("includes the confirmed month when finance asks for it", async () => {
        const eff = parseEffectiveFrom("2026-10-05", NOW) as any;
        const plan = await planPolicyEffects(eff, true, NOW);
        expect(plan.months).toHaveLength(3);
        expect(plan.skipped).toHaveLength(0);
    });
    it("crosses a year end", async () => {
        const plan = await planPolicyEffects(parseEffectiveFrom("2026-12-01", new Date(2027, 1, 10)) as any, true, new Date(2027, 1, 10));
        expect(plan.months.map((m) => `${m.year}-${m.month}`)).toEqual(["2026-12", "2027-1", "2027-2"]);
    });
});
