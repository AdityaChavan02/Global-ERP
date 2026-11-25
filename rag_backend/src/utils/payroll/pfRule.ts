// Copied from frontend/src/app/utils/ (same formulas). Keep the two copies in step.
/**
 * Provident fund rule used on payslips (kept identical to the backend's
 * payrollRules.ts; both read the same HR-editable policy values):
 *   basic at or above the wage ceiling -> the fixed cap (1800 today; HR can change it to 3000)
 *   basic below the ceiling -> rate x basic (12%)
 */
export interface PfPolicy {
  wageCeilingMonthly: number;
  capMonthly: number;
  rate: number;
}

export const DEFAULT_PF_POLICY: PfPolicy = { wageCeilingMonthly: 15000, capMonthly: 1800, rate: 0.12 };

export function computePf(basicPay: number, policy: PfPolicy = DEFAULT_PF_POLICY): number {
  if (!Number.isFinite(basicPay) || basicPay <= 0) return 0;
  // At or above the ceiling the fixed cap is charged; below it, the rate of basic.
  if (basicPay >= policy.wageCeilingMonthly) return Math.round(policy.capMonthly);
  return Math.round(basicPay * policy.rate);
}

/** Build the PF policy from the rows returned by the policy-config API; falls back to the defaults. */
export function pfPolicyFromConfig(rows: { key: string; value: unknown }[] | undefined): PfPolicy {
  const num = (key: string, fallback: number) => {
    const v = rows?.find((r) => r.key === key)?.value;
    return typeof v === "number" && Number.isFinite(v) ? v : fallback;
  };
  return {
    wageCeilingMonthly: num("statutory.pf_wage_ceiling_monthly", DEFAULT_PF_POLICY.wageCeilingMonthly),
    capMonthly: num("statutory.pf_contribution_cap_monthly", DEFAULT_PF_POLICY.capMonthly),
    rate: num("ctc.pf_employee_percent_of_basic_da", DEFAULT_PF_POLICY.rate),
  };
}
