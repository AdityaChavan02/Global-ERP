import { describe, it, expect } from "vitest";
import { computePf } from "../../src/utils/payroll/pfRule";
import { calculateCTCBreakdown, DEFAULT_CTC_POLICY, ctcPolicyFromConfig } from "../../src/utils/payroll/ctcCalculator";
import { calculatePayslip } from "../../src/utils/payroll/payslipCalculator";
import { breakupFromCtc, scaleStructure } from "../../src/services/salaryStructure.service";

const row = (key: string, value: unknown) => ({ key, value });
const rule2 = ctcPolicyFromConfig([row("statutory.pf_wage_ceiling_monthly", 25000), row("statutory.pf_contribution_cap_monthly", 3000)]);

describe("provident fund rule", () => {
    it("pays the cap when basic is at or above the ceiling and the rate below it", () => {
        expect(computePf(18000)).toBe(1800);
        expect(computePf(15000)).toBe(1800);
        expect(computePf(14999)).toBe(1800); // 12% of 14,999
        expect(computePf(12000)).toBe(1440);
        expect(computePf(0)).toBe(0);
    });
    it("follows a changed rule: cap 3,000 from 25,000", () => {
        expect(computePf(24999, rule2.pf)).toBe(3000);
        expect(computePf(25000, rule2.pf)).toBe(3000);
        expect(computePf(18000, rule2.pf)).toBe(2160);
        expect(computePf(40000, rule2.pf)).toBe(3000);
    });
});

describe("one CTC engine", () => {
    it("CTC = gross + employer PF + gratuity, under the default and a changed policy", () => {
        for (const policy of [DEFAULT_CTC_POLICY, rule2]) {
            for (const ctc of [250000, 300000, 432000, 840000, 1500000]) {
                const b = calculateCTCBreakdown(ctc, { policy });
                expect(Math.abs(b.grossSalary + b.pfEmployer + b.gratuity - ctc)).toBeLessThan(1);
            }
        }
    });
    it("the saved-structure breakup and the offer calculation agree", () => {
        for (const ctc of [300000, 432000, 840000]) {
            const b = calculateCTCBreakdown(ctc, { policy: rule2 });
            const s = breakupFromCtc(ctc, rule2);
            expect(s.basicAnnual).toBe(Math.round(b.basicSalary));
            expect(s.pfEmployeeAnnual).toBe(Math.round(b.pf));
            expect(s.pfEmployerAnnual).toBe(Math.round(b.pfEmployer));
            expect(s.flexiAnnual + s.basicAnnual + s.hraAnnual + s.conveyanceAnnual + s.medicalAnnual).toBe(s.grossAnnual);
        }
    });
    it("a changed PF rule changes the split, nothing else is hardcoded", () => {
        const a = calculateCTCBreakdown(432000).monthlyBreakdown.pf;
        const b = calculateCTCBreakdown(432000, { policy: rule2 }).monthlyBreakdown.pf;
        expect(Math.round(a)).toBe(1800);
        expect(Math.round(b)).toBe(2160);
    });
    it("a revised structure keeps its shape at the new CTC and recomputes PF from policy", () => {
        const old = { ctcAnnual: 432000, basicAnnual: 216000, hraAnnual: 86400, conveyanceAnnual: 0, medicalAnnual: 0, flexiAnnual: 129600, grossAnnual: 432000, ptAnnual: 2400, pfEmployeeAnnual: 25920, pfEmployerAnnual: 25920, gratuityAnnual: 0 };
        const n = scaleStructure(old, 864000, DEFAULT_CTC_POLICY);
        expect(n.basicAnnual).toBe(432000);
        expect(n.hraAnnual).toBe(172800);
        expect(n.grossAnnual).toBe(864000);
        expect(n.pfEmployeeAnnual).toBe(21600); // capped at 1,800 a month, not 12%
        expect(n.flexiAnnual).toBe(864000 - 432000 - 172800);
        expect(() => scaleStructure({ ...old, conveyanceAnnual: 500000 }, 100000, DEFAULT_CTC_POLICY)).toThrow(/too low/i);
    });
});

describe("loss of pay on a payslip", () => {
    const structure = { basic: 18000, hra: 7200, conveyance: 0, medical: 0, flexi: 10800, gross: 36000, pt: 200, pfEnabled: true, esiEmployee: 0, esiEmployer: 0 };
    const emp = { empNo: "E1", employeeName: "T", designation: "M", department: "F" };
    it("full earnings less the pay lost equals the earned pay, and net is unchanged", () => {
        const r = calculatePayslip(432000, 30, 3, emp, 9, 2026, { structure, ctcPolicy: DEFAULT_CTC_POLICY, pfPolicy: DEFAULT_CTC_POLICY.pf, payPolicy: { ptMonthly: 200 } });
        const fullSum = r.fullMonthly.basicSalary + r.fullMonthly.hra + r.fullMonthly.conveyance + r.fullMonthly.medicalAllowance + r.fullMonthly.flexiAllowance;
        const earned = r.basicSalary + r.hra + r.conveyance + r.medicalAllowance + r.flexiAllowance;
        expect(fullSum).toBe(36000);
        expect(earned).toBe(32400);
        expect(fullSum - earned).toBe(3600); // shown as the loss-of-pay deduction
        expect(r.netPayable).toBe(earned - r.totalDeductions);
    });
    it("PF is on the full basic before loss of pay, and follows the policy (owner, 2026-11-27)", () => {
        const low = calculatePayslip(432000, 30, 10, emp, 9, 2026, { structure, ctcPolicy: DEFAULT_CTC_POLICY, pfPolicy: DEFAULT_CTC_POLICY.pf });
        expect(low.epf).toBe(1800); // full basic 18,000 held at the default 15,000 ceiling, though 10 days are unpaid (earned basic would give 1,440)
        const full = calculatePayslip(432000, 30, 0, emp, 9, 2026, { structure, ctcPolicy: rule2, pfPolicy: rule2.pf });
        expect(full.epf).toBe(2160);
    });
});

describe("a CTC too low for the standard split", () => {
    it("shows no offer table and the structure screen refuses it, instead of a table that adds up wrongly", async () => {
        const { buildOfferSalaryRows } = await import("../../src/utils/payroll/ctcCalculator");
        expect(buildOfferSalaryRows(180000)).toHaveLength(0);
        expect(buildOfferSalaryRows(300000).length).toBeGreaterThan(5);
        expect(() => breakupFromCtc(180000, DEFAULT_CTC_POLICY)).toThrow(/too low/i);
    });
});
