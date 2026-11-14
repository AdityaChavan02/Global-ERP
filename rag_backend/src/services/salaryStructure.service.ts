import prisma from "../prisma/client";
import { PolicyConfigService } from "./policyConfig.service";
import { AuditService } from "./audit.service";

export interface CtcBreakup {
    ctcAnnual: number;
    basicAnnual: number;
    hraAnnual: number;
    conveyanceAnnual: number;
    medicalAnnual: number;
    flexiAnnual: number;
    grossAnnual: number;
    ptAnnual: number;
    pfEmployeeAnnual: number;
    pfEmployerAnnual: number;
    gratuityAnnual: number;
    esiApplicable: boolean;
    esiEmployeeAnnual: number;
    esiEmployerAnnual: number;
    netAnnual: number;
}

const round = (n: number) => Math.round(n);

/**
 * CTC -> full breakup (HRMS spec 5.3). Formula ported from the existing
 * frontend ctcCalculator.ts (Basic+DA = 50% of CTC, HRA = 50% of Basic+DA,
 * flat conveyance/medical/PT, 12% PF both sides, 4.81% gratuity, ESI at the
 * statutory wage ceiling) so this agrees with the numbers HR already sees
 * in Pay Slip Generation, rather than introducing a second formula. Every
 * percentage/flat figure is read from PolicyConfig, never hardcoded here.
 *
 * Design decisions (documented since the source formula was ambiguous on
 * these two points):
 * - "Components sum exactly to CTC" is defined as Basic + HRA + Conveyance
 *   + Medical + Flexi + PF(employee) + PF(employer) + Gratuity == CTC -
 *   i.e. CTC includes both sides of PF and gratuity as real employer cost.
 *   Flexi/special allowance is the exact balancing remainder, so this
 *   invariant holds by construction (never approximate/drifting).
 * - ESI (employee and employer) and TDS are NOT part of the CTC-to-100%
 *   reconciliation: ESI is a statutory deduction computed on gross, not a
 *   component of cost-to-company in this org's existing tool, and TDS is a
 *   payslip-time (fiscal-year, income-tax-slab) calculation out of scope
 *   for a Salary Structure record - that stays in Pay Slip Generation.
 */
export async function computeCtcBreakup(ctcAnnual: number): Promise<CtcBreakup> {
    if (!Number.isFinite(ctcAnnual) || ctcAnnual <= 0) {
        throw new Error("ctcAnnual must be a positive number.");
    }

    const policy = (await PolicyConfigService.getMany([
        "ctc.basic_da_percent_of_ctc",
        "ctc.hra_percent_of_basic_da",
        "ctc.conveyance_annual",
        "ctc.medical_annual",
        "ctc.pt_annual",
        "ctc.pf_employee_percent_of_basic_da",
        "ctc.pf_employer_percent_of_basic_da",
        "ctc.gratuity_percent_of_basic_da",
        "ctc.esi_employee_percent_of_gross",
        "ctc.esi_employer_percent_of_gross",
        "statutory.esi_wage_ceiling_monthly",
    ])) as Record<string, number>;

    const basicAnnual = round(ctcAnnual * policy["ctc.basic_da_percent_of_ctc"]);
    const hraAnnual = round(basicAnnual * policy["ctc.hra_percent_of_basic_da"]);
    const conveyanceAnnual = round(policy["ctc.conveyance_annual"]);
    const medicalAnnual = round(policy["ctc.medical_annual"]);
    const ptAnnual = round(policy["ctc.pt_annual"]);
    const pfEmployeeAnnual = round(basicAnnual * policy["ctc.pf_employee_percent_of_basic_da"]);
    const pfEmployerAnnual = round(basicAnnual * policy["ctc.pf_employer_percent_of_basic_da"]);
    const gratuityAnnual = round(basicAnnual * policy["ctc.gratuity_percent_of_basic_da"]);

    const fixedTotal = basicAnnual + hraAnnual + conveyanceAnnual + medicalAnnual + pfEmployeeAnnual + pfEmployerAnnual + gratuityAnnual;
    if (fixedTotal > ctcAnnual) {
        throw new Error(
            `CTC of ${ctcAnnual} is too low to cover statutory minimum components (${fixedTotal}). Enter a higher CTC.`
        );
    }

    const flexiAnnual = ctcAnnual - fixedTotal;
    const grossAnnual = basicAnnual + hraAnnual + conveyanceAnnual + medicalAnnual + flexiAnnual;
    const grossMonthly = grossAnnual / 12;

    // ESI covers employees whose gross wages are at or below the ceiling, and is charged on gross wages.
    const esiApplicable = grossMonthly <= policy["statutory.esi_wage_ceiling_monthly"];
    const esiEmployeeAnnual = esiApplicable ? round(grossAnnual * policy["ctc.esi_employee_percent_of_gross"]) : 0;
    const esiEmployerAnnual = esiApplicable ? round(grossAnnual * policy["ctc.esi_employer_percent_of_gross"]) : 0;

    const netAnnual = grossAnnual - ptAnnual - pfEmployeeAnnual - esiEmployeeAnnual;

    return {
        ctcAnnual,
        basicAnnual,
        hraAnnual,
        conveyanceAnnual,
        medicalAnnual,
        flexiAnnual,
        grossAnnual,
        ptAnnual,
        pfEmployeeAnnual,
        pfEmployerAnnual,
        gratuityAnnual,
        esiApplicable,
        esiEmployeeAnnual,
        esiEmployerAnnual,
        netAnnual,
    };
}

/**
 * Inserts a new versioned structure and closes the previously-open one.
 * Never mutates an existing row - this is what makes "don't retroactively
 * alter a past-dated structure" true by construction rather than a rule
 * that has to be separately enforced.
 */
export async function createSalaryStructure(
    employeeId: string,
    ctcAnnual: number,
    actor: { userId?: number; actorLabel?: string },
    reason?: string
) {
    const breakup = await computeCtcBreakup(ctcAnnual);
    const now = new Date();

    const created = await prisma.$transaction(async (tx) => {
        const current = await tx.salaryStructure.findFirst({
            where: { employeeId, effectiveTo: null },
            orderBy: { effectiveFrom: "desc" },
        });
        if (current) {
            await tx.salaryStructure.update({ where: { id: current.id }, data: { effectiveTo: now } });
        }
        return tx.salaryStructure.create({
            data: {
                employeeId,
                ...breakup,
                effectiveFrom: now,
                effectiveTo: null,
                revisionReason: reason,
                createdBy: actor.actorLabel,
            },
        });
    });

    await AuditService.logAction({
        userId: actor.userId,
        action: "Created Salary Structure",
        moduleName: "HRMS.SalaryStructure",
        recordId: employeeId,
        targetEmpno: employeeId,
        entityType: "SalaryStructure",
        entityId: created.id,
        newValue: created,
    });

    return created;
}

export async function getCurrentSalaryStructure(employeeId: string) {
    return prisma.salaryStructure.findFirst({
        where: { employeeId, effectiveTo: null },
        orderBy: { effectiveFrom: "desc" },
    });
}

export async function getSalaryStructureHistory(employeeId: string) {
    return prisma.salaryStructure.findMany({
        where: { employeeId },
        orderBy: { effectiveFrom: "desc" },
    });
}

/**
 * Contract workers are paid a rate agreed per person, not the company CTC formula: monthly rate
 * = gross, Basic half of it, HRA half of Basic, the rest flexi, no PF or ESI (their contractor
 * carries those), Professional Tax as the company sets it. Matches the structures already stored
 * for the contractor workers. Closes the previous structure and opens a new one.
 */
export async function setContractorWorkerRate(
    employeeId: string,
    monthlyRate: number,
    actor: { userId?: number; actorLabel?: string },
) {
    if (!Number.isFinite(monthlyRate) || monthlyRate <= 0) throw new Error("The monthly rate must be a positive number.");
    const ptAnnual = Number(await PolicyConfigService.get<number>("ctc.pt_annual")) || 2400;
    const ctcAnnual = round(monthlyRate * 12);
    const basicAnnual = round(ctcAnnual * 0.5);
    const hraAnnual = round(basicAnnual * 0.5);
    const flexiAnnual = ctcAnnual - basicAnnual - hraAnnual;
    const now = new Date();
    const created = await prisma.$transaction(async (tx) => {
        const current = await tx.salaryStructure.findFirst({ where: { employeeId, effectiveTo: null }, orderBy: { effectiveFrom: "desc" } });
        if (current) await tx.salaryStructure.update({ where: { id: current.id }, data: { effectiveTo: now } });
        return tx.salaryStructure.create({
            data: {
                employeeId, ctcAnnual, basicAnnual, hraAnnual, conveyanceAnnual: 0, medicalAnnual: 0, flexiAnnual,
                grossAnnual: ctcAnnual, ptAnnual, pfEmployeeAnnual: 0, pfEmployerAnnual: 0, gratuityAnnual: 0,
                esiApplicable: false, esiEmployeeAnnual: 0, esiEmployerAnnual: 0, netAnnual: ctcAnnual - ptAnnual,
                effectiveFrom: now, effectiveTo: null, revisionReason: "Contractor worker rate", createdBy: actor.actorLabel,
            },
        });
    });
    await AuditService.logAction({
        userId: actor.userId, action: "Set contractor worker rate", moduleName: "HRMS.SalaryStructure",
        recordId: employeeId, targetEmpno: employeeId, entityType: "SalaryStructure", entityId: created.id, newValue: created,
    });
    return created;
}
