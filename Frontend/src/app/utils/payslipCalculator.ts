import { CTCBreakdown, calculateCTCBreakdown } from "./ctcCalculator";

export interface PayslipResult {
  // Employee info (pass-through)
  empNo: string;
  employeeName: string;
  designation: string;
  department: string;

  // Period info
  payMonth: number; // 1-12
  payYear: number;
  totalDays: number;
  lopDays: number;
  paidDays: number;
  annualCtc: number;

  // Adjusted monthly earnings (after LOP proration)
  basicSalary: number;
  hra: number;
  conveyance: number;
  medicalAllowance: number;
  flexiAllowance: number;
  grossEarnings: number;

  // Adjusted deductions
  epf: number;
  pt: number;
  esi: number;
  tds: number;
  totalDeductions: number;

  // Employer contributions (adjusted)
  employerEpf: number;
  employerEsi: number;

  // Final
  netPayable: number;

  // Full monthly amounts (before LOP) for reference
  fullMonthly: {
    basicSalary: number;
    hra: number;
    conveyance: number;
    medicalAllowance: number;
    flexiAllowance: number;
    grossEarnings: number;
    epf: number;
    pt: number;
    esi: number;
    tds: number;
    totalDeductions: number;
    netPayable: number;
    employerEpf: number;
    employerEsi: number;
  };
}

/**
 * Calculate a monthly payslip with LOP (Loss of Pay) deduction.
 *
 * The formula is simple pro-rata:
 *   Paid Days = Total Working Days - LOP Days
 *   Proration Factor = Paid Days / Total Working Days
 *   Each earning component = (Annual / 12) × Proration Factor
 *   Each deduction component = (Annual / 12) × Proration Factor
 *   PT (Professional Tax) = ₹200 fixed if paidDays > 0, else ₹0
 */
export function calculatePayslip(
  annualCtc: number,
  totalDays: number,
  lopDays: number,
  employee: {
    empNo: string;
    employeeName: string;
    designation: string;
    department: string;
    employmentType?: string;
  },
  payMonth: number,
  payYear: number
): PayslipResult {
  const breakdown = calculateCTCBreakdown(annualCtc, {
    employmentType: employee.employmentType,
  });
  const m = breakdown.monthlyBreakdown;

  const safeLop = Math.max(0, Math.min(lopDays, totalDays));
  const paidDays = totalDays - safeLop;
  const prorationFactor = totalDays > 0 ? paidDays / totalDays : 0;

  // Full monthly amounts (before LOP)
  const fullBasic = m.basicSalary || 0;
  const fullHra = m.hra || 0;
  const fullConveyance = m.conveyanceAllowance || 0;
  const fullMedical = m.medicalAllowance || 0;
  const fullFlexi = m.flexiAllowance || 0;
  const fullGross = m.grossSalary || 0;
  const fullEpf = m.pf || 0;
  const fullPt = m.pt || 0;
  const fullEsi = m.esi || 0;
  const fullTds = m.tds || 0;
  const fullEmployerEpf = m.pfEmployer || 0;
  const fullEmployerEsi = m.esiEmployer || 0;
  const fullTotalDeductions = fullEpf + fullPt + fullEsi + fullTds;
  const fullNet = fullGross - fullTotalDeductions;

  // Adjusted amounts (after LOP proration)
  const adjBasic = Math.round(fullBasic * prorationFactor);
  const adjHra = Math.round(fullHra * prorationFactor);
  const adjConveyance = Math.round(fullConveyance * prorationFactor);
  const adjMedical = Math.round(fullMedical * prorationFactor);
  const adjFlexi = Math.round(fullFlexi * prorationFactor);
  const adjGross = adjBasic + adjHra + adjConveyance + adjMedical + adjFlexi;

  // Deductions (pro-rated, except PT which is fixed ₹200 if worked at all)
  const adjEpf = Math.round(fullEpf * prorationFactor);
  const adjPt = paidDays > 0 ? 200 : 0; // PT is fixed ₹200/month if employee worked any day
  const adjEsi = Math.round(fullEsi * prorationFactor);
  const adjTds = Math.round(fullTds * prorationFactor);
  const adjTotalDeductions = adjEpf + adjPt + adjEsi + adjTds;

  // Employer contributions (pro-rated)
  const adjEmployerEpf = Math.round(fullEmployerEpf * prorationFactor);
  const adjEmployerEsi = Math.round(fullEmployerEsi * prorationFactor);

  const adjNet = adjGross - adjTotalDeductions;

  return {
    empNo: employee.empNo,
    employeeName: employee.employeeName,
    designation: employee.designation,
    department: employee.department,
    payMonth,
    payYear,
    totalDays,
    lopDays: safeLop,
    paidDays,
    annualCtc,
    basicSalary: adjBasic,
    hra: adjHra,
    conveyance: adjConveyance,
    medicalAllowance: adjMedical,
    flexiAllowance: adjFlexi,
    grossEarnings: adjGross,
    epf: adjEpf,
    pt: adjPt,
    esi: adjEsi,
    tds: adjTds,
    totalDeductions: adjTotalDeductions,
    employerEpf: adjEmployerEpf,
    employerEsi: adjEmployerEsi,
    netPayable: adjNet,
    fullMonthly: {
      basicSalary: Math.round(fullBasic),
      hra: Math.round(fullHra),
      conveyance: Math.round(fullConveyance),
      medicalAllowance: Math.round(fullMedical),
      flexiAllowance: Math.round(fullFlexi),
      grossEarnings: Math.round(fullGross),
      epf: Math.round(fullEpf),
      pt: Math.round(fullPt),
      esi: Math.round(fullEsi),
      tds: Math.round(fullTds),
      totalDeductions: Math.round(fullTotalDeductions),
      netPayable: Math.round(fullNet),
      employerEpf: Math.round(fullEmployerEpf),
      employerEsi: Math.round(fullEmployerEsi),
    },
  };
}

/**
 * Get a formatted month-year string from month number and year.
 * e.g. (8, 2026) => "August 2026"
 */
export function formatPayMonth(month: number, year: number): string {
  const date = new Date(year, month - 1, 1);
  return date.toLocaleString("default", { month: "long", year: "numeric" });
}

/**
 * Get the default number of working days for a given month.
 * Returns 26 as the standard Indian working days convention.
 */
export function getDefaultWorkingDays(): number {
  return 26;
}
