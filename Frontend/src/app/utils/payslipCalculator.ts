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

  // Overtime and Advance Pay
  otHours: number;
  hourlyRate: number;
  overtime: number;
  advance: number;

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
    overtime: number;
    advance: number;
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
export interface PayslipExtraOptions {
  otHours?: number;
  advanceDeduction?: number;
  employeeClass?: string;
  isContractor?: boolean;
}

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
  payYear: number,
  opts?: PayslipExtraOptions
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

  // Overtime (OT) Pay calculation:
  // Office staff (9:30 to 18:30): No OT pay.
  // Company operators (e.g. Prasad): Per day salary / 8.5 * OT hours
  // Contractor operators: Per day salary / 8.0 * OT hours
  const isOffice = opts?.employeeClass === "OFFICE_STAFF";
  const isContractor = opts?.isContractor ?? false;
  const otHours = Math.max(0, opts?.otHours ?? 0);
  const perDayRate = totalDays > 0 ? (fullGross / totalDays) : 0;
  let hourlyRate = 0;
  if (!isOffice) {
    if (isContractor) {
      hourlyRate = perDayRate / 8.0;
    } else {
      hourlyRate = perDayRate / 8.5;
    }
  }
  const otPay = isOffice ? 0 : Math.round(hourlyRate * otHours);

  // Advance deduction (default ₹2,000 if advance given, or custom edited amount)
  const advance = Math.max(0, opts?.advanceDeduction ?? 0);

  // Deductions (pro-rated, except PT which is fixed ₹200 if worked at all)
  const adjEpf = Math.round(fullEpf * prorationFactor);
  const adjPt = paidDays > 0 ? 200 : 0; // PT is fixed ₹200/month if employee worked any day
  const adjEsi = Math.round(fullEsi * prorationFactor);
  const adjTds = Math.round(fullTds * prorationFactor);
  const adjTotalDeductions = adjEpf + adjPt + adjEsi + adjTds + advance;

  // Final earnings including OT
  const finalGross = adjGross + otPay;

  // Employer contributions (pro-rated)
  const adjEmployerEpf = Math.round(fullEmployerEpf * prorationFactor);
  const adjEmployerEsi = Math.round(fullEmployerEsi * prorationFactor);

  const adjNet = finalGross - adjTotalDeductions;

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
    otHours,
    hourlyRate: Math.round(hourlyRate * 100) / 100,
    overtime: otPay,
    advance,
    grossEarnings: finalGross,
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
      grossEarnings: Math.round(fullGross + otPay),
      overtime: otPay,
      advance,
      epf: Math.round(fullEpf),
      pt: Math.round(fullPt),
      esi: Math.round(fullEsi),
      tds: Math.round(fullTds),
      totalDeductions: Math.round(fullTotalDeductions + advance),
      netPayable: Math.round(fullNet + otPay - advance),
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
