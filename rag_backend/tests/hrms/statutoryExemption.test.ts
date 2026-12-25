import { describe, it, expect } from "vitest";
import { statutoryOff, monthsSince, type ExemptionRules } from "../../src/utils/payroll/statutoryExemption";
import { calculatePayslip } from "../../src/utils/payroll/payslipCalculator";

const rules: ExemptionRules = { traineeOn: true, traineePfMonths: 12, traineePtEsiMonths: 12, contractOn: false, contractPfMonths: 12, contractPtEsiMonths: 12, exemptPeople: [], pfPeople: [] };
const trainee = { EMPNO: "E9", employmentType: "INTERN", dateOfJoining: new Date("2026-01-01T00:00:00Z") };

describe("trainee statutory deductions", () => {
    it("pays none in the first year, PF and PT/ESI after it", () => {
        expect(statutoryOff(trainee, 12, 2026, rules)).toEqual({ pf: true, pt: true, esi: true });
        expect(statutoryOff(trainee, 1, 2027, rules)).toEqual({ pf: false, pt: false, esi: false });
    });
    it("lets PF start earlier than PT and ESI", () => {
        expect(statutoryOff(trainee, 7, 2026, { ...rules, traineePfMonths: 6 })).toEqual({ pf: false, pt: true, esi: true });
    });
    it("leaves contract staff alone unless switched on, and honours the lists", () => {
        const c = { EMPNO: "E8", employmentType: "CONTRACT", dateOfJoining: new Date("2026-10-01T00:00:00Z") };
        expect(statutoryOff(c, 12, 2026, rules).pf).toBe(false);
        expect(statutoryOff(c, 12, 2026, { ...rules, contractOn: true }).pf).toBe(true);
        expect(statutoryOff(trainee, 12, 2026, { ...rules, pfPeople: ["E9"] }).pf).toBe(false);
        expect(statutoryOff({ EMPNO: "E1", employmentType: "PERMANENT" }, 12, 2026, { ...rules, exemptPeople: ["E1"] })).toEqual({ pf: true, pt: true, esi: true });
    });
    it("counts completed months from joining", () => {
        expect(monthsSince(new Date("2026-01-15T00:00:00Z"), 2, 2027)).toBe(12);
        expect(monthsSince(new Date("2026-01-15T00:00:00Z"), 1, 2027)).toBe(11);
    });
});

describe("payslip for an exempt trainee", () => {
    it("has no PF, PT or ESI", () => {
        const emp = { empNo: "E9", employeeName: "T", designation: "Trainee", department: "x", employmentType: "INTERN" } as any;
        const p = calculatePayslip(180000, 31, 0, emp, 12, 2026, { statutoryOff: { pf: true, pt: true, esi: true } });
        expect([p.epf, p.pt, p.esi]).toEqual([0, 0, 0]);
        const q = calculatePayslip(180000, 31, 0, emp, 12, 2026, {});
        expect(q.epf).toBeGreaterThan(0);
    });
});
