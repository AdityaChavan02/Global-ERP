import prisma from "../prisma/client";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";
import { CtcPolicy, ctcPolicyFromConfig } from "../utils/payroll/ctcCalculator";

/**
 * The CTC and statutory values (PF ceiling and cap, PF rates, ESI, PT, gratuity, the CTC split) exactly as saved in
 * Policy Configuration. Read from the table every time, so a change HR saves applies to the very next calculation.
 */
export async function loadPolicyRows(): Promise<{ key: string; value: unknown }[]> {
    return prisma.policyConfig.findMany({ where: { organizationId: DEFAULT_ORG_ID }, select: { key: true, value: true } });
}

export async function loadCtcPolicy(): Promise<CtcPolicy> {
    return ctcPolicyFromConfig(await loadPolicyRows());
}
