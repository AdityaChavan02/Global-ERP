import { buildOfferSalaryRows, calculateCTCBreakdown } from "../utils/ctcCalculator";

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

describe("buildOfferSalaryRows", () => {
  const rows = buildOfferSalaryRows(1200000);
  const get = (label: string) => rows.find((r) => r.label === label)!;

  it("ends with the total cost to company equal to the input CTC", () => {
    const total = get("Total cost to company");
    expect(total.kind).toBe("cost");
    expect(Math.round(total.annual)).toBe(1200000);
  });

  it("nets gross salary down by exactly the statutory deductions", () => {
    const gross = get("Gross salary").annual;
    const deductions = rows
      .filter((r) => r.kind === "deduction")
      .reduce((s, r) => s + r.annual, 0);
    expect(get("Net take-home").annual).toBeCloseTo(gross - deductions, 2);
  });

  it("carries PF and professional tax as deductions and monthly = annual / 12", () => {
    expect(rows.some((r) => r.kind === "deduction" && r.label.includes("Provident fund"))).toBe(true);
    expect(get("Professional tax").kind).toBe("deduction");
    rows.forEach((r) => expect(r.monthly).toBeCloseTo(r.annual / 12, 6));
  });

  it("drops zero-value optional lines", () => {
    expect(buildOfferSalaryRows(0)).toHaveLength(0);
    // a low CTC has no TDS once the rebate applies
    expect(buildOfferSalaryRows(500000).some((r) => r.label === "Income tax (TDS)")).toBe(false);
  });
});
