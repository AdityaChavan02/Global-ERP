import { calculateCTCBreakdown } from "../utils/ctcCalculator";

describe("CTC Calculator", () => {
  it("should calculate correct breakdown for ₹910,000 CTC", () => {
    const ctc = 910000;
    const breakdown = calculateCTCBreakdown(ctc);

    console.log("=== CTC Breakdown Test ===");
    console.log(`Input CTC: ₹${ctc.toLocaleString("en-IN")}`);
    console.log(`Basic Salary (50%): ₹${breakdown.basicSalary.toLocaleString("en-IN")}`);
    console.log(`HRA (50% of Basic): ₹${breakdown.hra.toLocaleString("en-IN")}`);
    console.log(`Conveyance: ₹${breakdown.conveyanceAllowance.toLocaleString("en-IN")}`);
    console.log(`Medical: ₹${breakdown.medicalAllowance.toLocaleString("en-IN")}`);
    console.log(`Gross Salary: ₹${breakdown.grossSalary.toLocaleString("en-IN")}`);
    console.log(`PF Employee: ₹${breakdown.pf.toLocaleString("en-IN")}`);
    console.log(`Net Salary: ₹${breakdown.netSalary.toLocaleString("en-IN")}`);
    console.log(`Total CTC: ₹${breakdown.totalCTC.toLocaleString("en-IN")}`);

    // Basic verifications
    expect(breakdown.basicSalary).toBe(ctc * 0.5);
    expect(breakdown.hra).toBe(breakdown.basicSalary * 0.5);
    expect(breakdown.pf).toBe(breakdown.basicSalary * 0.12);
  });

  it("should show monthly breakdown correctly", () => {
    const ctc = 600000;
    const breakdown = calculateCTCBreakdown(ctc);

    console.log("\n=== Monthly Breakdown for ₹600,000 CTC ===");
    console.log(`Basic (Monthly): ₹${breakdown.monthlyBreakdown.basicSalary.toLocaleString("en-IN")}`);
    console.log(`Gross Salary (Monthly): ₹${breakdown.monthlyBreakdown.grossSalary.toLocaleString("en-IN")}`);
    console.log(`Net Salary (Monthly): ₹${breakdown.monthlyBreakdown.netSalary.toLocaleString("en-IN")}`);

    // Verify monthly calculations
    expect(breakdown.monthlyBreakdown.basicSalary).toBeCloseTo(
      breakdown.basicSalary / 12,
      2
    );
  });
});
