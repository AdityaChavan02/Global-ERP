import { describe, it, expect } from "vitest";
import { calculatePayslip } from "../../src/utils/payroll/payslipCalculator";

// Owner's rule: PF is on the full monthly basic, even with unpaid days.
describe("PF with unpaid days", () => {
  it("stays on full basic", () => {
    const month = { basic: 10000, hra: 4000, conveyance: 0, medical: 0, flexi: 0, gross: 14000, pt: 200, pfEnabled: true, esiEmployee: 0, esiEmployer: 0 };
    const run = (lop: number) => calculatePayslip(0, 30, lop, { empNo: "1", employeeName: "A", designation: "", department: "" } as any, 12, 2026, { structure: month } as any);
    expect(run(10).epf).toBe(run(0).epf);
    expect(run(0).epf).toBe(1200);
  });
});
