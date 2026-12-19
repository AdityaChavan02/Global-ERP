import prisma from "../prisma/client";
import { AuditService } from "./audit.service";
import { PolicyConfigService } from "./policyConfig.service";
import { loadCtcPolicy } from "./payrollPolicy.service";
import { calculateCTCBreakdown, CtcPolicy } from "../utils/payroll/ctcCalculator";
import { computePf } from "../utils/payroll/pfRule";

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
 * CTC -> full breakup. This is the same calculation the offer letter, the HR preview and the payslip fallback use
 * (utils/payroll/ctcCalculator.ts), driven by Policy Configuration: Basic+DA share of CTC, HRA share of basic, flat
 * conveyance / medical / PT, the PF rule (the fixed cap at or above the wage ceiling, the rate below it), gratuity and
 * ESI. CTC covers gross pay + employer PF + gratuity, so the flexi / special allowance is the exact balancing
 * remainder and the invariant holds by construction. ESI and TDS are statutory deductions on the payslip, not part of
 * the CTC reconciliation.
 */
export function breakupFromCtc(ctcAnnual: number, policy: CtcPolicy): CtcBreakup {
    if (!Number.isFinite(ctcAnnual) || ctcAnnual <= 0) {
        throw new Error("ctcAnnual must be a positive number.");
    }
    const b = calculateCTCBreakdown(ctcAnnual, { policy, tdsOverride: 0 });
    const basicAnnual = round(b.basicSalary);
    const hraAnnual = round(b.hra);
    const conveyanceAnnual = round(b.conveyanceAllowance);
    const medicalAnnual = round(b.medicalAllowance);
    const pfEmployeeAnnual = round(b.pf);
    const pfEmployerAnnual = round(b.pfEmployer);
    const gratuityAnnual = round(b.gratuity);
    const fixedTotal = basicAnnual + hraAnnual + conveyanceAnnual + medicalAnnual + pfEmployerAnnual + gratuityAnnual;
    if (fixedTotal > ctcAnnual) {
        throw new Error(`CTC of ${ctcAnnual} is too low to cover statutory minimum components (${fixedTotal}). Enter a higher CTC.`);
    }
    const flexiAnnual = ctcAnnual - fixedTotal;
    const grossAnnual = basicAnnual + hraAnnual + conveyanceAnnual + medicalAnnual + flexiAnnual;
    const esiApplicable = grossAnnual / 12 <= policy.esiCeilingMonthly;
    const esiEmployeeAnnual = esiApplicable ? round(grossAnnual * policy.esiEmployeePercent) : 0;
    const esiEmployerAnnual = esiApplicable ? round(grossAnnual * policy.esiEmployerPercent) : 0;
    const ptAnnual = round(b.pt);
    return {
        ctcAnnual, basicAnnual, hraAnnual, conveyanceAnnual, medicalAnnual, flexiAnnual, grossAnnual, ptAnnual,
        pfEmployeeAnnual, pfEmployerAnnual, gratuityAnnual, esiApplicable, esiEmployeeAnnual, esiEmployerAnnual,
        netAnnual: grossAnnual - ptAnnual - pfEmployeeAnnual - esiEmployeeAnnual,
    };
}

export async function computeCtcBreakup(ctcAnnual: number): Promise<CtcBreakup> {
    return breakupFromCtc(ctcAnnual, await loadCtcPolicy());
}

type StructureRow = {
    ctcAnnual: number; basicAnnual: number; hraAnnual: number; conveyanceAnnual: number; medicalAnnual: number;
    flexiAnnual: number; grossAnnual: number; ptAnnual: number; pfEmployeeAnnual: number; pfEmployerAnnual: number;
    gratuityAnnual: number;
};

/**
 * The same salary shape at a new CTC: Basic and HRA move in proportion, the flat conveyance / medical stay, the
 * company's gross-equals-CTC convention is kept when the old structure used it, and the flexi allowance is the
 * balance. PF, ESI and gratuity are recomputed from Policy Configuration, never carried over from the old figures.
 */
export function scaleStructure(old: StructureRow, newCtc: number, policy: CtcPolicy, contractStaff = false): CtcBreakup {
    if (!Number.isFinite(newCtc) || newCtc <= 0) throw new Error("ctcAnnual must be a positive number.");
    const ratio = newCtc / old.ctcAnnual;
    const basicAnnual = round(old.basicAnnual * ratio);
    const hraAnnual = round(old.hraAnnual * ratio);
    const grossAnnual = Math.abs(old.grossAnnual - old.ctcAnnual) < 1 ? round(newCtc) : round(old.grossAnnual * ratio);
    const flexiAnnual = grossAnnual - basicAnnual - hraAnnual - old.conveyanceAnnual - old.medicalAnnual;
    if (flexiAnnual < 0) throw new Error(`CTC of ${newCtc} is too low for this salary structure. Enter a higher CTC.`);
    const pfEmployeeAnnual = old.pfEmployeeAnnual > 0 ? computePf(basicAnnual / 12, policy.pf) * 12 : 0;
    const pfEmployerAnnual = old.pfEmployerAnnual > 0 ? computePf(basicAnnual / 12, { ...policy.pf, rate: policy.pfEmployerRate }) * 12 : 0;
    const esiApplicable = !contractStaff && grossAnnual / 12 <= policy.esiCeilingMonthly;
    const esiEmployeeAnnual = esiApplicable ? round(grossAnnual * policy.esiEmployeePercent) : 0;
    const esiEmployerAnnual = esiApplicable ? round(grossAnnual * policy.esiEmployerPercent) : 0;
    return {
        ctcAnnual: round(newCtc), basicAnnual, hraAnnual, conveyanceAnnual: old.conveyanceAnnual, medicalAnnual: old.medicalAnnual,
        flexiAnnual, grossAnnual, ptAnnual: old.ptAnnual, pfEmployeeAnnual, pfEmployerAnnual,
        gratuityAnnual: old.gratuityAnnual > 0 ? round(basicAnnual * policy.gratuityPercentOfBasic) : 0,
        esiApplicable, esiEmployeeAnnual, esiEmployerAnnual,
        netAnnual: grossAnnual - old.ptAnnual - pfEmployeeAnnual - esiEmployeeAnnual,
    };
}

/**
 * What payroll will use for this person at this CTC. If they have a current structure it is that structure's shape at
 * the new CTC; if not, the standard policy split. Both the preview on screen and the saved version come from here, so
 * what HR sees is exactly what is saved.
 */
export async function structureForCtc(employeeId: string, ctcAnnual: number): Promise<{ breakup: CtcBreakup; basis: "SAME_SHAPE" | "STANDARD_SPLIT" }> {
    const policy = await loadCtcPolicy();
    const current = await prisma.salaryStructure.findFirst({ where: { employeeId, effectiveTo: null }, orderBy: { effectiveFrom: "desc" } });
    if (current) return { breakup: scaleStructure(current, ctcAnnual, policy), basis: "SAME_SHAPE" };
    return { breakup: breakupFromCtc(ctcAnnual, policy), basis: "STANDARD_SPLIT" };
}

/**
 * After a person's CTC changes (a salary revision, a promotion, an edit in Employee Master) payroll must follow it.
 * A person who has a current salary structure gets a new version at the new CTC, so payslips pick it up; a person
 * with no structure is paid from the standard split of their CTC and needs nothing. Contract workers have their own
 * rate and are left alone. Returns true when a new version was saved.
 */
export async function reviseStructureForCtc(
    employeeId: string,
    ctcAnnual: number,
    actor: { userId?: number; actorLabel?: string },
    reason: string,
): Promise<boolean> {
    const emp = await prisma.employee.findUnique({ where: { EMPNO: employeeId }, select: { employmentType: true, contractorId: true } });
    if (!emp || emp.contractorId || (emp.employmentType as string) === "CONTRACTOR_LABOR") return false;
    const current = await prisma.salaryStructure.findFirst({ where: { employeeId, effectiveTo: null }, orderBy: { effectiveFrom: "desc" } });
    if (!current || Math.abs(current.ctcAnnual - ctcAnnual) < 1) return false;
    const breakup = scaleStructure(current, ctcAnnual, await loadCtcPolicy(), (emp.employmentType as string) === "CONTRACT");
    const now = new Date();
    const created = await prisma.$transaction(async (tx) => {
        await tx.salaryStructure.update({ where: { id: current.id }, data: { effectiveTo: now } });
        return tx.salaryStructure.create({
            data: { employeeId, ...breakup, effectiveFrom: now, effectiveTo: null, revisionReason: reason, createdBy: actor.actorLabel },
        });
    });
    await AuditService.logAction({
        userId: actor.userId, action: "Revised Salary Structure", moduleName: "HRMS.SalaryStructure", recordId: employeeId,
        targetEmpno: employeeId, entityType: "SalaryStructure", entityId: created.id, newValue: created,
    });
    return true;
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
    if (!Number.isFinite(monthlyRate) || monthlyRate <= 0) throw new Error("The monthly rate needs to be a positive number.");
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
