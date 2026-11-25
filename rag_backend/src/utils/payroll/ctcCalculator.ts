// Copied from frontend/src/app/utils/ (same formulas). Keep the two copies in step.
import { PfPolicy, DEFAULT_PF_POLICY, computePf, pfPolicyFromConfig } from "./pfRule";

export interface CTCBreakdown {
  // Employee side
  basicSalary: number;
  basicPlusDa: number;
  da: number;
  hra: number;
  conveyance: number;
  conveyanceAllowance: number;
  medicalAllowance: number;
  flexiAllowance: number;
  grossSalary: number;
  pt: number;
  pf: number;
  esi: number;
  tds: number;
  netSalary: number;

  // Employer side
  pfEmployer: number;
  esiEmployer: number;
  totalEmployerContribution: number;

  // Benefits
  gratuity: number;
  reimbursement: number;
  variable: number;
  totalBenefits: number;

  // Final
  totalCTC: number;
  monthlyBreakdown: Record<string, number>;
}

/**
 * Every rate and amount the CTC split depends on. They come from Policy Configuration (see
 * ctcPolicyFromConfig); the defaults below are only the fallback when a key is missing.
 */
export interface CtcPolicy {
  basicPercentOfCtc: number;
  hraPercentOfBasic: number;
  conveyanceAnnual: number;
  medicalAnnual: number;
  ptAnnual: number;
  gratuityPercentOfBasic: number;
  esiEmployeePercent: number;
  esiEmployerPercent: number;
  esiCeilingMonthly: number;
  /** PF ceiling, cap and the employee rate. */
  pf: PfPolicy;
  /** Employer PF rate below the ceiling (above it the same fixed cap applies). */
  pfEmployerRate: number;
}

export const DEFAULT_CTC_POLICY: CtcPolicy = {
  basicPercentOfCtc: 0.5,
  hraPercentOfBasic: 0.5,
  conveyanceAnnual: 19200,
  medicalAnnual: 15000,
  ptAnnual: 2400,
  gratuityPercentOfBasic: 0.0481,
  esiEmployeePercent: 0.0075,
  esiEmployerPercent: 0.0325,
  esiCeilingMonthly: 21000,
  pf: DEFAULT_PF_POLICY,
  pfEmployerRate: 0.12,
};

/** Reads the CTC and statutory values out of the policy-config rows; missing keys keep their defaults. */
export function ctcPolicyFromConfig(rows: { key: string; value: unknown }[] | undefined): CtcPolicy {
  const num = (key: string, fallback: number) => {
    const v = rows?.find((r) => r.key === key)?.value;
    return typeof v === "number" && Number.isFinite(v) ? v : fallback;
  };
  const d = DEFAULT_CTC_POLICY;
  return {
    basicPercentOfCtc: num("ctc.basic_da_percent_of_ctc", d.basicPercentOfCtc),
    hraPercentOfBasic: num("ctc.hra_percent_of_basic_da", d.hraPercentOfBasic),
    conveyanceAnnual: num("ctc.conveyance_annual", d.conveyanceAnnual),
    medicalAnnual: num("ctc.medical_annual", d.medicalAnnual),
    ptAnnual: num("ctc.pt_annual", d.ptAnnual),
    gratuityPercentOfBasic: num("ctc.gratuity_percent_of_basic_da", d.gratuityPercentOfBasic),
    esiEmployeePercent: num("ctc.esi_employee_percent_of_gross", d.esiEmployeePercent),
    esiEmployerPercent: num("ctc.esi_employer_percent_of_gross", d.esiEmployerPercent),
    esiCeilingMonthly: num("statutory.esi_wage_ceiling_monthly", d.esiCeilingMonthly),
    pf: pfPolicyFromConfig(rows),
    pfEmployerRate: num("ctc.pf_employer_percent_of_basic_da", d.pfEmployerRate),
  };
}

interface CTCCalculationOptions {
  tdsOverride?: number | null;
  employmentType?: string;
  /** Rates and amounts from Policy Configuration. Left out, the long-standing defaults apply. */
  policy?: CtcPolicy;
}

export function calculateCTCBreakdown(
  ctcAmount: number,
  options: CTCCalculationOptions = {}
): CTCBreakdown {
  const safeCTC = Number.isFinite(ctcAmount) ? Math.max(0, ctcAmount) : 0;
  const pol = options.policy ?? DEFAULT_CTC_POLICY;

  const basicPlusDa = safeCTC * pol.basicPercentOfCtc;
  const basicSalary = basicPlusDa;
  const da = 0;
  const hra = basicPlusDa * pol.hraPercentOfBasic;
  // A zero or missing CTC has no fixed allowances either (it must not produce a payslip out of nothing).
  const hasCtc = safeCTC > 0;
  const conveyanceAllowance = hasCtc ? pol.conveyanceAnnual : 0;
  const conveyance = conveyanceAllowance;
  const medicalAllowance = hasCtc ? pol.medicalAnnual : 0;
  const pt = hasCtc ? pol.ptAnnual : 0;
  // PF follows the company rule: the fixed cap when basic reaches the ceiling, the rate below it.
  const pf = computePf(basicPlusDa / 12, pol.pf) * 12;
  const pfEmployer = computePf(basicPlusDa / 12, { ...pol.pf, rate: pol.pfEmployerRate }) * 12;
  const gratuity = basicPlusDa * pol.gratuityPercentOfBasic;
  const reimbursement = 0;
  const variable = 0;

  const flexiAllowance = Math.max(
    0,
    safeCTC -
      basicPlusDa -
      hra -
      conveyanceAllowance -
      medicalAllowance -
      pfEmployer -
      gratuity -
      reimbursement -
      variable
  );

  const grossSalary =
    basicPlusDa + hra + conveyanceAllowance + medicalAllowance + flexiAllowance;
  const grossMonthly = grossSalary / 12;

  // ESI covers employees whose gross wages are at or below the ceiling, charged on gross wages
  // (rates from Policy Configuration). CONTRACT staff are covered through their contractor.
  let esi = 0;
  let esiEmployer = 0;
  if (options.employmentType !== "CONTRACT" && grossMonthly <= pol.esiCeilingMonthly) {
    esi = grossSalary * pol.esiEmployeePercent;
    esiEmployer = grossSalary * pol.esiEmployerPercent;
  }
  const autoTds = calculateNewRegimeTDS(grossSalary);
  const tds =
    typeof options.tdsOverride === "number" && Number.isFinite(options.tdsOverride)
      ? Math.max(0, options.tdsOverride)
      : autoTds;
  const netSalary = grossSalary - pt - pf - esi - tds;
  const totalEmployerContribution = pfEmployer + esiEmployer;
  const totalBenefits = gratuity + reimbursement + variable;
  const totalCTC = safeCTC;

  const monthlyBreakdown = {
    basicSalary: basicSalary / 12,
    basicPlusDa: basicPlusDa / 12,
    da: da / 12,
    hra: hra / 12,
    conveyance: conveyance / 12,
    conveyanceAllowance: conveyanceAllowance / 12,
    medicalAllowance: medicalAllowance / 12,
    flexiAllowance: flexiAllowance / 12,
    grossSalary: grossSalary / 12,
    pf: pf / 12,
    esi: esi / 12,
    pt: pt / 12,
    tds: tds / 12,
    netSalary: netSalary / 12,
    pfEmployer: pfEmployer / 12,
    esiEmployer: esiEmployer / 12,
    totalEmployerContribution: totalEmployerContribution / 12,
    gratuity: gratuity / 12,
    reimbursement: reimbursement / 12,
    variable: variable / 12,
    totalBenefits: totalBenefits / 12,
    totalCTC: totalCTC / 12,
  };

  return {
    basicSalary,
    basicPlusDa,
    da,
    hra,
    conveyance,
    conveyanceAllowance,
    medicalAllowance,
    flexiAllowance,
    grossSalary,
    pt,
    pf,
    esi,
    tds,
    netSalary,
    pfEmployer,
    esiEmployer,
    totalEmployerContribution,
    gratuity,
    reimbursement,
    variable,
    totalBenefits,
    totalCTC,
    monthlyBreakdown,
  };
}

export type OfferSalaryRowKind = "earning" | "subtotal" | "deduction" | "cost";

export interface OfferSalaryRow {
  label: string;
  annual: number;
  monthly: number;
  kind: OfferSalaryRowKind;
}

/**
 * The salary structure shown on an offer letter - earnings, the gross
 * subtotal, statutory deductions, the net take-home, then the employer-side
 * cost that makes up the CTC. Shared by the HR "Send offer" preview, the
 * candidate-facing accept page and the offer-letter PDF so all three show the
 * exact same numbers. Zero-value optional lines (flexi, ESI, TDS) are dropped.
 */
export function buildOfferSalaryRows(
  ctcAmount: number,
  options: CTCCalculationOptions = {}
): OfferSalaryRow[] {
  if (!Number.isFinite(ctcAmount) || ctcAmount <= 0) return [];
  const b = calculateCTCBreakdown(ctcAmount, options);
  // Below the floor the standard split cannot add up (the flat allowances alone use up the CTC): show no table
  // rather than a table whose parts exceed the CTC. The salary structure screen refuses such a CTC the same way.
  if (b.grossSalary + b.pfEmployer + b.gratuity - ctcAmount > 1) return [];
  const row = (
    label: string,
    annual: number,
    kind: OfferSalaryRowKind
  ): OfferSalaryRow => ({ label, annual, monthly: annual / 12, kind });

  const rows: (OfferSalaryRow | null)[] = [
    row("Basic + DA", b.basicPlusDa, "earning"),
    row("HRA", b.hra, "earning"),
    row("Conveyance allowance", b.conveyanceAllowance, "earning"),
    row("Medical allowance", b.medicalAllowance, "earning"),
    b.flexiAllowance > 0 ? row("Flexi / special allowance", b.flexiAllowance, "earning") : null,
    row("Gross salary", b.grossSalary, "subtotal"),
    row("Professional tax", b.pt, "deduction"),
    row("Provident fund (employee)", b.pf, "deduction"),
    b.esi > 0 ? row("ESI (employee)", b.esi, "deduction") : null,
    b.tds > 0 ? row("Income tax (TDS)", b.tds, "deduction") : null,
    row("Net take-home", b.netSalary, "subtotal"),
    row("Provident fund (employer)", b.pfEmployer, "cost"),
    b.esiEmployer > 0 ? row("ESI (employer)", b.esiEmployer, "cost") : null,
    row("Gratuity", b.gratuity, "cost"),
    row("Total cost to company", b.totalCTC, "cost"),
  ];

  return rows.filter((r): r is OfferSalaryRow => r !== null);
}

function calculateNewRegimeTDS(grossAnnualSalary: number): number {
  const standardDeduction = 75000;
  const taxableIncome = Math.max(0, grossAnnualSalary - standardDeduction);
  const rebate = taxableIncome <= 1200000 ? 60000 : 0;

  let tax: number;

  if (taxableIncome <= 400000) {
    tax = 0;
  } else if (taxableIncome <= 800000) {
    tax = (taxableIncome - 400000) * 0.05;
  } else if (taxableIncome <= 1200000) {
    tax = (taxableIncome - 800000) * 0.1 + 20000;
  } else if (taxableIncome <= 1600000) {
    tax = (taxableIncome - 1200000) * 0.15 + 60000;
  } else if (taxableIncome <= 2000000) {
    tax = (taxableIncome - 1600000) * 0.2 + 120000;
  } else if (taxableIncome <= 2400000) {
    tax = (taxableIncome - 2000000) * 0.25 + 200000;
  } else {
    tax = (taxableIncome - 2400000) * 0.3 + 300000;
  }

  return Math.max(0, tax - rebate);
}
