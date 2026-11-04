import { describe, it, expect } from "vitest";
import { computeDiwaliBonus, financialYearOf, isBonusEligible } from "../../src/utils/bonusRules";

const diwali = new Date(2026, 10, 8); // 8 Nov 2026
const base = { annualSalary: 1200000, bonusDate: diwali, percent: 0.0833 };

describe("Diwali bonus", () => {
    it("financial year runs April to March", () => {
        expect(financialYearOf(new Date(2026, 10, 8)).label).toBe("2026-27");
        expect(financialYearOf(new Date(2027, 1, 1)).label).toBe("2026-27");
        expect(financialYearOf(new Date(2026, 3, 1)).days).toBe(365);
    });

    it("someone who joined before the year pays on April to Diwali", () => {
        const r = computeDiwaliBonus({ ...base, joinDate: new Date(2020, 0, 1) });
        expect(r.from).toEqual(new Date(2026, 3, 1));
        expect(r.days).toBe(222); // 1 Apr to 8 Nov
        expect(r.amount).toBe(Math.round(((1200000 * 222) / 365) * 0.0833));
    });

    it("an August joiner is paid on August to Diwali only", () => {
        const r = computeDiwaliBonus({ ...base, joinDate: new Date(2026, 7, 1) });
        expect(r.days).toBe(100); // 1 Aug to 8 Nov
        expect(r.amount).toBe(Math.round(((1200000 * 100) / 365) * 0.0833));
    });

    it("never exceeds one year's salary", () => {
        const r = computeDiwaliBonus({ ...base, bonusDate: new Date(2027, 2, 31), joinDate: new Date(2020, 0, 1) });
        expect(r.days).toBe(365);
        expect(r.amount).toBe(Math.round(1200000 * 0.0833));
    });

    it("joined after Diwali, or no salary, gets nothing", () => {
        expect(computeDiwaliBonus({ ...base, joinDate: new Date(2026, 11, 1) }).amount).toBe(0);
        expect(computeDiwaliBonus({ ...base, annualSalary: 0, joinDate: new Date(2020, 0, 1) }).amount).toBe(0);
    });

    it("only office staff on the company payroll are eligible", () => {
        expect(isBonusEligible({ employeeClass: "OFFICE_STAFF", contractorId: null, employmentType: "PERMANENT" })).toBe(true);
        expect(isBonusEligible({ employeeClass: "OPERATOR", contractorId: null, employmentType: "PERMANENT" })).toBe(false);
        expect(isBonusEligible({ employeeClass: "OFFICE_STAFF", contractorId: "c1", employmentType: "PERMANENT" })).toBe(false);
        expect(isBonusEligible({ employeeClass: "OFFICE_STAFF", contractorId: null, employmentType: "CONTRACTOR_LABOR" })).toBe(false);
    });
});
