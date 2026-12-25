// Copied from frontend/src/app/utils/ (same formulas). Keep the two copies in step.
import { CTCBreakdown, CtcPolicy, calculateCTCBreakdown } from "./ctcCalculator";
import { PfPolicy, DEFAULT_PF_POLICY, computePf } from "./pfRule";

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

  // Where the paid days come from (worked / holiday / weekly off / leave), shown separately
  // on the payslip. Every paid day pays the same per-day amount.
  workedDays: number;
  holidayDays: number;
  weeklyOffDays: number;
  perDayRate: number;
  // Casual-leave account: earned so far, taken this month (and what that is worth), left.
  clEarned: number;
  clTaken: number;
  clBalance: number;
  clAmount: number;
  // Arrears: weekly-off days worked this month, how many were used against lost days this month,
  // and what is left in the financial year (April to March). Total paid days = worked days + paid
  // holidays + weekly offs + leave + arrearAdjusted.
  arrearDays: number;
  arrearAdjusted: number;
  arrearBalance: number;
  /** Lost days made good from the earned-leave balance this month (after arrears). */
  leaveAdjusted: number;

  // Overtime and Advance Pay
  otHours: number;
  hourlyRate: number;
  overtime: number;
  advance: number;
  /** Bank EMI the company pays on the person's behalf, taken from salary. */
  emi: number;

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
export interface PayStructureMonthly {
  basic: number;
  hra: number;
  conveyance: number;
  medical: number;
  flexi: number;
  gross: number;
  pt: number;
  pfEnabled: boolean;
  esiEmployee: number;
  esiEmployer: number;
}

export interface PayPolicy {
  pfEnabled?: boolean;
  esiEnabled?: boolean;
  /** ESI applies when the monthly gross is at or below this. */
  esiCeiling?: number;
  ptEnabled?: boolean;
  ptMonthly?: number;
  ptFebruary?: number;
  overtimeEnabled?: boolean;
  overtimeHoursPerDay?: number;
}

export interface PayslipExtraOptions {
  /** The employee's salary structure (monthly). When present it is the source of the pay components. */
  structure?: PayStructureMonthly;
  /** Monthly income tax to deduct. Defaults to 0, as on the salary structure. */
  tdsOverride?: number;
  otHours?: number;
  advanceDeduction?: number;
  /** The month's bank EMI taken from salary. */
  emiDeduction?: number;
  /** Which statutory deductions this person does not pay yet (trainees and contract staff, per Policy Configuration). */
  statutoryOff?: { pf: boolean; pt: boolean; esi: boolean };
  employeeClass?: string;
  isContractor?: boolean;
  /** Overtime is paid only when true (set for the two operators flagged in Employee Master). */
  overtimeEligible?: boolean;
  /** Hours in the OT rate's day (8, the Factory Act single rate). */
  overtimeHoursPerDay?: number;
  /** PF ceiling / cap / rate from Policy Configuration. */
  pfPolicy?: PfPolicy;
  /** All CTC and statutory values from Policy Configuration (used when there is no salary structure). */
  ctcPolicy?: CtcPolicy;
  /** Holiday and weekly-off day counts for the month (from the attendance register). */
  dayBreakdown?: {
    holiday: number; weeklyOff: number; leave: number;
    /** Days actually worked (weekly offs worked included). */
    worked?: number;
    arrearsEarned?: number; arrearsAdjusted?: number; arrearsBalance?: number; leaveAdjusted?: number;
  };
  /** ESI percentages of the gross actually earned (Policy Configuration). */
  esiRates?: { employee: number; employer: number };
  /** Switches and amounts from Policy Configuration. Anything left out keeps the long-standing default. */
  payPolicy?: PayPolicy;
  /** Contract workers: this worker own rate per overtime hour (replaces one day gross / days / 8). */
  overtimeHourlyRate?: number;
  /** Casual-leave account at month end (from leave balances). */
  leave?: { earned: number; takenThisMonth: number; balance: number };
}

export function calculatePayslip(
  annualCtc: number,
  totalDaysIn: number,
  lopDaysIn: number,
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
  // Bad input (blank, NaN, negative) must never produce a NaN payslip: fall back to a 30-day month with no loss of pay.
  const totalDays = Number.isFinite(totalDaysIn) && totalDaysIn > 0 ? totalDaysIn : 30;
  const lopDays = Number.isFinite(lopDaysIn) ? lopDaysIn : 0;
  // Payroll follows the salary structure, which has no income tax line. TDS is 0 unless set.
  const breakdown = calculateCTCBreakdown(annualCtc, {
    employmentType: employee.employmentType,
    tdsOverride: opts?.tdsOverride ?? 0,
    policy: opts?.ctcPolicy,
  });
  const s = opts?.structure;
  // With a salary structure, the components are the company's own figures (gross = structure gross).
  const m = s
    ? {
        ...breakdown.monthlyBreakdown,
        basicSalary: s.basic,
        hra: s.hra,
        conveyanceAllowance: s.conveyance,
        medicalAllowance: s.medical,
        flexiAllowance: Math.max(0, s.gross - s.basic - s.hra - s.conveyance - s.medical), // balancing figure, so the parts add up to gross
        grossSalary: s.gross,
        pt: s.pt,
        esi: s.esiEmployee,
        esiEmployer: s.esiEmployer,
        tds: 0,
      }
    : breakdown.monthlyBreakdown;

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
  const pfPolicy = opts?.pfPolicy ?? opts?.ctcPolicy?.pf ?? DEFAULT_PF_POLICY;
  // PF applies to everyone on the company payroll (12% of basic when basic is under the ceiling).
  // Only contract workers, who are paid through their contractor, are left out when the structure has no PF.
  const pfOff = (!!s && !s.pfEnabled && employee.employmentType === "CONTRACTOR_LABOR") || opts?.payPolicy?.pfEnabled === false || opts?.statutoryOff?.pf === true;
  // PF is on the full monthly basic: capped above the ceiling, 12% below it.
  const fullEpf = pfOff ? 0 : computePf(m.basicSalary || 0, pfPolicy);
  const fullPt = opts?.statutoryOff?.pt ? 0 : m.pt || 0;
  const fullEsi = opts?.statutoryOff?.esi ? 0 : m.esi || 0;
  const fullTds = m.tds || 0;
  const fullEmployerEpf = fullEpf;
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

  // Overtime (OT) pay: only for employees flagged eligible in Employee Master (the two
  // operators, each with their own daily threshold). One day's gross / days in month /
  // 8 hours, per extra hour. Everyone else earns none, whatever their attendance.
  const otEligible = (opts?.overtimeEligible ?? false) && opts?.payPolicy?.overtimeEnabled !== false;
  const otHours = otEligible ? Math.max(0, opts?.otHours ?? 0) : 0;
  const perDayRate = totalDays > 0 ? (fullGross / totalDays) : 0;
  const ownRate = opts?.overtimeHourlyRate && opts.overtimeHourlyRate > 0 ? opts.overtimeHourlyRate : null;
  const hourlyRate = otEligible ? (ownRate ?? perDayRate / (opts?.payPolicy?.overtimeHoursPerDay || opts?.overtimeHoursPerDay || 8)) : 0;
  const otPay = Math.round(hourlyRate * otHours);

  // Advance deduction (default ₹2,000 if advance given, or custom edited amount)
  const advance = Math.max(0, opts?.advanceDeduction ?? 0);
  const emi = Math.max(0, opts?.emiDeduction ?? 0);

  // Deductions (pro-rated, except PT which is fixed ₹200 if worked at all)
  // PF is on the full basic, before loss of pay (loss of pay is a deduction made after the statutory calculation).
  const adjEpf = fullEpf;
  // Professional tax: a fixed amount for the month (February can differ) when the person was paid for any day.
  const pp = opts?.payPolicy;
  const adjPt = pp?.ptEnabled === false || opts?.statutoryOff?.pt || paidDays <= 0 || adjGross <= 0 ? 0 : (payMonth === 2 ? (pp?.ptFebruary ?? 300) : (pp?.ptMonthly ?? 200));
  const adjTds = Math.round(fullTds * prorationFactor);

  // Final earnings including OT
  const finalGross = adjGross + otPay;

  // ESI is a percentage of the gross actually earned (0.75% employee, 3.25% employer), not a prorated
  // share of the full-month figure. It applies only to people whose structure carries ESI, which is
  // those with a monthly gross at or below the ceiling (21,000).
  const esiRates = opts?.esiRates ?? { employee: 0.0075, employer: 0.0325 };
  const money2 = (n: number) => Math.round(n * 100) / 100;
  // Covered when the monthly gross is within the ceiling (Policy Configuration); contract staff are covered through their contractor.
  const contractStaff = employee.employmentType === "CONTRACTOR_LABOR" || employee.employmentType === "CONTRACT";
  const esiCovered = pp?.esiEnabled === false || opts?.statutoryOff?.esi || contractStaff
    ? false
    : pp?.esiCeiling != null ? fullGross <= pp.esiCeiling : fullEsi > 0;
  const adjEsi = esiCovered ? money2(finalGross * esiRates.employee) : 0;
  const adjEmployerEsi = esiCovered ? money2(finalGross * esiRates.employer) : 0;
  const adjTotalDeductions = money2(adjEpf + adjPt + adjEsi + adjTds + advance + emi);

  // Employer contributions
  const adjEmployerEpf = adjEpf;

  const adjNet = money2(finalGross - adjTotalDeductions);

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
    workedDays: opts?.dayBreakdown?.worked ?? Math.max(0, paidDays - (opts?.dayBreakdown?.holiday ?? 0) - (opts?.dayBreakdown?.weeklyOff ?? 0) - (opts?.dayBreakdown?.leave ?? 0)),
    arrearDays: opts?.dayBreakdown?.arrearsEarned ?? 0,
    arrearAdjusted: opts?.dayBreakdown?.arrearsAdjusted ?? 0,
    arrearBalance: opts?.dayBreakdown?.arrearsBalance ?? 0,
    leaveAdjusted: opts?.dayBreakdown?.leaveAdjusted ?? 0,
    holidayDays: opts?.dayBreakdown?.holiday ?? 0,
    weeklyOffDays: opts?.dayBreakdown?.weeklyOff ?? 0,
    perDayRate: Math.round(perDayRate * 100) / 100,
    clEarned: opts?.leave?.earned ?? 0,
    clTaken: opts?.leave?.takenThisMonth ?? 0,
    clBalance: opts?.leave?.balance ?? 0,
    clAmount: Math.round(perDayRate * (opts?.leave?.takenThisMonth ?? 0)),
    otHours,
    hourlyRate: Math.round(hourlyRate * 100) / 100,
    overtime: otPay,
    advance,
    emi,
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
      totalDeductions: Math.round(fullTotalDeductions + advance + emi),
      netPayable: Math.round(fullNet + otPay - advance - emi),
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
