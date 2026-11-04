import { describe, it, expect } from "vitest";
import { computeDiwaliBonus, bonusPeriodEnd, isBonusEligible } from "../../src/utils/bonusRules";

const diwali = new Date(2026, 10, 8); // 8 Nov 2026
const base = { monthlySalary: 100000, bonusDate: diwali, percent: 0.0833 };

describe("Diwali bonus", () => {
    it("counts up to the last day of the month before Diwali, not the days after it", () => {
        expect(bonusPeriodEnd(diwali)).toEqual(new Date(2026, 9, 31)); // 31 Oct
        expect(bonusPeriodEnd(new Date(2027, 9, 29))).toEqual(new Date(2027, 8, 30)); // Diwali 29 Oct -> 30 Sep
    });

    it("a full year behind them gets exactly 12 months, whenever they joined", () => {
        const r = computeDiwaliBonus({ ...base, joinDate: new Date(2020, 5, 17) });
        expect(r.months).toBe(12);
        expect(r.from).toEqual(new Date(2025, 10, 1)); // 1 Nov 2025
        expect(r.to).toEqual(new Date(2026, 9, 31));
        expect(r.amount).toBe(Math.round(1200000 * 0.0833));
    });

    it("never exceeds one year, even for a very long-serving employee", () => {
        expect(computeDiwaliBonus({ ...base, joinDate: new Date(2001, 0, 1) }).months).toBe(12);
    });

    it("someone who joined 4 months before is paid on 4 months", () => {
        const r = computeDiwaliBonus({ ...base, joinDate: new Date(2026, 6, 1) }); // 1 Jul -> Jul, Aug, Sep, Oct
        expect(r.months).toBe(4);
        expect(r.amount).toBe(Math.round(400000 * 0.0833));
    });

    it("a part-month at joining counts by days", () => {
        const r = computeDiwaliBonus({ ...base, joinDate: new Date(2026, 6, 16) }); // 16-31 Jul = 16 of 31 days
        expect(r.months).toBeCloseTo(3 + 16 / 31, 2);
    });

    it("joined in the Diwali month or later gets nothing", () => {
        expect(computeDiwaliBonus({ ...base, joinDate: new Date(2026, 10, 2) }).amount).toBe(0);
        expect(computeDiwaliBonus({ ...base, monthlySalary: 0, joinDate: new Date(2020, 0, 1) }).amount).toBe(0);
    });

    it("loss-of-pay days reduce the salary the bonus is paid on", () => {
        // 12 months, with 15 unpaid days in a 30-day month (Sep 2026) = half a month lost
        const r = computeDiwaliBonus({
            ...base, joinDate: new Date(2020, 0, 1),
            lossOfPay: { "2026-09": { lopDays: 15, totalDays: 30 } },
        });
        expect(r.months).toBe(12);
        expect(r.lossOfPayMonths).toBe(0.5);
        expect(r.amount).toBe(Math.round(100000 * 11.5 * 0.0833));
    });

    it("loss-of-pay outside the period is ignored", () => {
        const r = computeDiwaliBonus({
            ...base, joinDate: new Date(2020, 0, 1),
            lossOfPay: { "2025-09": { lopDays: 10, totalDays: 30 }, "2026-11": { lopDays: 5, totalDays: 30 } },
        });
        expect(r.lossOfPayMonths).toBe(0);
    });

    it("someone who left part-way is paid to their last day", () => {
        const r = computeDiwaliBonus({ ...base, joinDate: new Date(2020, 0, 1), exitDate: new Date(2026, 2, 31) });
        expect(r.to).toEqual(new Date(2026, 2, 31));
        expect(r.months).toBe(5); // Nov 2025 - Mar 2026
    });

    it("is payable from the 10th to the 15th of the Diwali month", () => {
        const r = computeDiwaliBonus({ ...base, joinDate: new Date(2020, 0, 1) });
        expect(r.payableFrom).toEqual(new Date(2026, 10, 10));
        expect(r.payableTo).toEqual(new Date(2026, 10, 15));
    });

    it("only office staff on the company payroll are eligible", () => {
        expect(isBonusEligible({ employeeClass: "OFFICE_STAFF", contractorId: null, employmentType: "PERMANENT" })).toBe(true);
        expect(isBonusEligible({ employeeClass: "OPERATOR", contractorId: null, employmentType: "PERMANENT" })).toBe(false);
        expect(isBonusEligible({ employeeClass: "OFFICE_STAFF", contractorId: "c1", employmentType: "PERMANENT" })).toBe(false);
        expect(isBonusEligible({ employeeClass: "OFFICE_STAFF", contractorId: null, employmentType: "CONTRACTOR_LABOR" })).toBe(false);
    });
});
