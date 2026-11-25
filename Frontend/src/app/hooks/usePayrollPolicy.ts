import { useEffect, useState } from "react";
import { request } from "../services/apiClient";
import { CtcPolicy, DEFAULT_CTC_POLICY } from "../utils/ctcCalculator";

/**
 * The CTC and statutory rates currently saved in Policy Configuration (PF ceiling and cap, PF and ESI rates, PT,
 * gratuity, the CTC split). Fetched fresh whenever a screen that calculates pay opens, so a change HR saves is used
 * the next time any calculation runs. Falls back to the defaults only if the server cannot be reached.
 */
export function usePayrollPolicy(): CtcPolicy {
  const [policy, setPolicy] = useState<CtcPolicy>(DEFAULT_CTC_POLICY);
  useEffect(() => {
    let alive = true;
    request<{ success: boolean; policy: CtcPolicy }>(`/payroll-calc/policy`)
      .then((r) => { if (alive && r.success) setPolicy(r.policy); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, []);
  return policy;
}
