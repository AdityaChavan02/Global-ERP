import { describe, it, expect } from "vitest";
import { emiDueIn } from "../../src/services/emi.service";
import { calculatePayslip } from "../../src/utils/payroll/payslipCalculator";

const plan = { monthlyAmount: 3000, startMonth: "2026-12", installments: 3 as number | null, active: true };

describe("EMI due in a month", () => {
    it("starts at the start month and runs for the number of instalments", () => {
        expect(emiDueIn(plan, "2026-11")).toBe(0);
        expect(emiDueIn(plan, "2026-12")).toBe(3000);
        expect(emiDueIn(plan, "2027-02")).toBe(3000);
        expect(emiDueIn(plan, "2027-03")).toBe(0);
    });
    it("runs until stopped when no count is set, and not at all when stopped", () => {
        expect(emiDueIn({ ...plan, installments: null }, "2030-01")).toBe(3000);
        expect(emiDueIn({ ...plan, active: false }, "2026-12")).toBe(0);
    });
});

describe("payslip with EMI", () => {
    const emp = { empNo: "E1", employeeName: "A", designation: "x", department: "y", employmentType: "FULL_TIME" } as any;
    it("takes the EMI off net pay and adds it to total deductions", () => {
        const a = calculatePayslip(600000, 31, 0, emp, 12, 2026, { advanceDeduction: 1000 });
        const b = calculatePayslip(600000, 31, 0, emp, 12, 2026, { advanceDeduction: 1000, emiDeduction: 3000 });
        expect(b.emi).toBe(3000);
        expect(a.emi).toBe(0);
        expect(Math.round((a.netPayable - b.netPayable) * 100) / 100).toBe(3000);
        expect(Math.round((b.totalDeductions - a.totalDeductions) * 100) / 100).toBe(3000);
    });
});
