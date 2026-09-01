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

interface CTCCalculationOptions {
  tdsOverride?: number | null;
  employmentType?: string;
}

export function calculateCTCBreakdown(
  ctcAmount: number,
  options: CTCCalculationOptions = {}
): CTCBreakdown {
  const safeCTC = Number.isFinite(ctcAmount) ? Math.max(0, ctcAmount) : 0;

  const basicPlusDa = safeCTC * 0.5;
  const basicSalary = basicPlusDa;
  const da = 0;
  const hra = basicPlusDa * 0.5;
  const conveyanceAllowance = 19200;
  const conveyance = conveyanceAllowance;
  const medicalAllowance = 1250 * 12;
  const pt = 2400;
  const pf = basicPlusDa * 0.12;
  const pfEmployer = basicPlusDa * 0.12;
  const gratuity = (basicPlusDa / 12) * 0.0481 * 12;
  const reimbursement = 0;
  const variable = 0;

  const flexiAllowance = Math.max(
    0,
    safeCTC -
      basicPlusDa -
      hra -
      conveyanceAllowance -
      medicalAllowance -
      pf -
      gratuity -
      reimbursement -
      variable
  );

  const grossSalary =
    basicPlusDa + hra + conveyanceAllowance + medicalAllowance + flexiAllowance;
  const grossMonthly = grossSalary / 12;
  const basicMonthly = basicPlusDa / 12;
  
  // ESI condition: must not be CONTRACT, and Basic Salary < 21000
  let esi = 0;
  let esiEmployer = 0;
  if (options.employmentType !== "CONTRACT" && basicMonthly < 21000) {
    // 0.75% for employee, 3.25% for employer
    esi = basicMonthly * 0.0075 * 12;
    esiEmployer = basicMonthly * 0.0325 * 12;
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

function calculateNewRegimeTDS(grossAnnualSalary: number): number {
  const standardDeduction = 75000;
  const taxableIncome = Math.max(0, grossAnnualSalary - standardDeduction);
  const rebate = taxableIncome <= 1200000 ? 60000 : 0;

  let tax = 0;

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
