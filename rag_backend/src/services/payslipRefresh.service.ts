import { Request, Response } from "express";
import prisma from "../prisma/client";
import { getCurrentPayPeriod } from "../controllers/payslipController";
import { calculatePayslip, PayStructureMonthly, PayPolicy } from "../utils/payroll/payslipCalculator";
import { pfPolicyFromConfig } from "../utils/payroll/pfRule";
import { ctcPolicyFromConfig } from "../utils/payroll/ctcCalculator";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";
import { syncLeaveBalancesFromLedger } from "./payrollLedger.service";

/**
 * Keeps saved payslips in step with attendance. Each saved payslip is recalculated with the
 * same calculator and inputs the salary page uses, and only the saved figures are overwritten.
 * Nothing is emailed: emailing stays with the explicit Generate action.
 */

export type PayPeriod = {
    totalDays: number;
    lopByEmpNo: Record<string, number>;
    otHoursByEmpNo: Record<string, number>;
    otEligibleByEmpNo: Record<string, boolean>;
    advanceByEmpNo: Record<string, number>;
    emiByEmpNo?: Record<string, number>;
    statutoryOffByEmpNo?: Record<string, { pf: boolean; pt: boolean; esi: boolean }>;
    dayBreakdownByEmpNo: Record<string, {
        holiday: number; weeklyOff: number; leave: number; worked?: number;
        arrearsEarned?: number; arrearsAdjusted?: number; arrearsBalance?: number; leaveAdjusted?: number;
    }>;
    leaveByEmpNo: Record<string, { earned: number; takenThisMonth: number; balance: number }>;
    structureByEmpNo: Record<string, PayStructureMonthly>;
    payPolicy?: PayPolicy;
    hourlyRateByEmpNo?: Record<string, number>;
    esiRates?: { employee: number; employer: number };
};

/** The salary page's own period data, produced by the same endpoint the page calls. */
export async function loadPayPeriod(month: number, year: number, empNos?: string[]): Promise<PayPeriod | null> {
    let body: any = null;
    const req = { query: { month: String(month), year: String(year), ...(empNos?.length ? { empnos: empNos.join(",") } : {}) } } as unknown as Request;
    const res = {
        status() { return this; },
        json(d: any) { body = d; return this; },
    } as unknown as Response;
    await getCurrentPayPeriod(req, res);
    return body?.success ? (body as PayPeriod) : null;
}

/** Recalculates one saved payslip from a loaded period. Returns true when the row changed. */
export async function refreshStoredPayslip(
    empNo: string,
    month: number,
    year: number,
    period: PayPeriod,
    pfRows: { key: string; value: unknown }[],
    opts: { createIfMissing?: boolean; dryRun?: boolean; out?: (fields: Record<string, unknown>) => void } = {},
): Promise<boolean> {
    const row = await prisma.payslip.findUnique({
        where: { empNo_payMonth_payYear: { empNo, payMonth: month, payYear: year } },
    });
    if (!row && !opts.createIfMissing) return false;

    const emp = await prisma.employee.findUnique({
        where: { EMPNO: empNo },
        select: { name: true, designation: true, department: true, ctcPA: true, employmentType: true, contractorId: true },
    });
    const ctc = Number(String(emp?.ctcPA ?? "").replace(/[^\d.]/g, ""));
    if (!emp || !(ctc > 0)) return false;
    if (emp.contractorId || (emp.employmentType as string) === "CONTRACTOR_LABOR") return false; // contract workers: attendance sheet only

    const totalDays = period.totalDays;
    const lopDays = Math.min(totalDays, period.lopByEmpNo[empNo] ?? 0);
    const result = calculatePayslip(
        ctc,
        totalDays,
        lopDays,
        {
            empNo,
            employeeName: emp.name,
            designation: emp.designation ?? "N/A",
            department: emp.department ?? "N/A",
            employmentType: emp.employmentType,
        },
        month,
        year,
        {
            otHours: period.otHoursByEmpNo[empNo] ?? 0,
            advanceDeduction: period.advanceByEmpNo[empNo] ?? 0,
            emiDeduction: period.emiByEmpNo?.[empNo] ?? 0,
            statutoryOff: period.statutoryOffByEmpNo?.[empNo],
            overtimeEligible: !!period.otEligibleByEmpNo[empNo],
            pfPolicy: pfPolicyFromConfig(pfRows),
            ctcPolicy: ctcPolicyFromConfig(pfRows),
            esiRates: period.esiRates ?? {
                employee: Number(pfRows.find((r) => r.key === "ctc.esi_employee_percent_of_gross")?.value ?? 0.0075),
                employer: Number(pfRows.find((r) => r.key === "ctc.esi_employer_percent_of_gross")?.value ?? 0.0325),
            },
            payPolicy: period.payPolicy,
            overtimeHourlyRate: period.hourlyRateByEmpNo?.[empNo],
            dayBreakdown: period.dayBreakdownByEmpNo[empNo],
            leave: period.leaveByEmpNo[empNo],
            structure: period.structureByEmpNo?.[empNo],
        },
    );

    const fields = {
            employeeName: emp.name,
            designation: emp.designation ?? null,
            department: emp.department ?? null,
            totalDays: result.totalDays,
            lopDays: result.lopDays,
            paidDays: result.paidDays,
            annualCtc: result.annualCtc,
            basicSalary: result.basicSalary,
            hra: result.hra,
            conveyance: result.conveyance,
            medicalAllowance: result.medicalAllowance,
            flexiAllowance: result.flexiAllowance,
            grossEarnings: result.grossEarnings,
            overtime: result.overtime,
            workedDays: result.workedDays,
            holidayDays: result.holidayDays,
            weeklyOffDays: result.weeklyOffDays,
            clEarned: result.clEarned,
            clTaken: result.clTaken,
            clBalance: result.clBalance,
            clAmount: result.clAmount,
            arrearDays: result.arrearDays,
            arrearAdjusted: result.arrearAdjusted,
            arrearBalance: result.arrearBalance,
            leaveAdjusted: result.leaveAdjusted,
            advance: result.advance,
            emi: result.emi,
            otHours: result.otHours,
            hourlyRate: result.hourlyRate,
            epf: result.epf,
            pt: result.pt,
            esi: result.esi,
            tds: result.tds,
            totalDeductions: result.totalDeductions,
            employerEpf: result.employerEpf,
            employerEsi: result.employerEsi,
            netPayable: result.netPayable,
            ...fullEarningsOf(result),
    };
opts.out?.(fields);    if (opts.dryRun) return true; // worked out and handed back, nothing saved
    await prisma.payslip.upsert({
        where: { empNo_payMonth_payYear: { empNo, payMonth: month, payYear: year } },
        update: fields,
        create: { ...fields, empNo, payMonth: month, payYear: year, generatedBy: "payroll-regenerate" },
    });
    return true;
}

/** Refreshes every saved payslip for one month. Safe to call often; a failure is logged, never thrown. */
export async function refreshStoredPayslipsForMonth(month: number, year: number): Promise<number> {
    try {
        const rows = await prisma.payslip.findMany({
            where: { payMonth: month, payYear: year },
            select: { empNo: true },
        });
        if (rows.length === 0) return 0;
        const period = await loadPayPeriod(month, year);
        if (!period) return 0;
        const pfRows = await prisma.policyConfig.findMany({
            where: { organizationId: DEFAULT_ORG_ID },
            select: { key: true, value: true },
        });
        let changed = 0;
        for (const r of rows) {
            if (await refreshStoredPayslip(r.empNo, month, year, period, pfRows)) changed++;
        }
        return changed;
    } catch (err) {
        console.error(`[payslip-refresh] ${month}/${year} failed:`, err);
        return 0;
    }
}

/** The current and previous month, the periods attendance changes usually touch. */
export async function refreshRecentStoredPayslips(now: Date = new Date()): Promise<void> {
    const current = { m: now.getMonth() + 1, y: now.getFullYear() };
    const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    await refreshStoredPayslipsForMonth(current.m, current.y);
    await refreshStoredPayslipsForMonth(prev.getMonth() + 1, prev.getFullYear());
    await syncLeaveBalancesFromLedger(now).catch((e) => console.error("[leave-balance-sync] failed:", e));
}

/**
 * Rebuilds the payslips of a month from attendance, salary structures and the current rules,
 * creating any that were never saved for the listed people. Nothing is emailed.
 */
export async function regeneratePayslipsForMonth(month: number, year: number, empNos: string[]): Promise<{ done: number; skipped: string[] }> {
    const period = await loadPayPeriod(month, year);
    if (!period) return { done: 0, skipped: empNos };
    const pfRows = await prisma.policyConfig.findMany({ where: { organizationId: DEFAULT_ORG_ID }, select: { key: true, value: true } });
    let done = 0;
    const skipped: string[] = [];
    for (const empNo of empNos) {
        const ok = await refreshStoredPayslip(empNo, month, year, period, pfRows, { createIfMissing: true }).catch(() => false);
        if (ok) done++; else skipped.push(empNo);
    }
    return { done, skipped };
}

/**
 * The payslip shows full monthly earnings and loss of pay as a deduction. These are the full amounts for the month and
 * what was lost: full earnings less the earnings actually paid for the days worked (overtime is not part of either).
 */
export function fullEarningsOf(r: { fullMonthly: { basicSalary: number; hra: number; conveyance: number; medicalAllowance: number; flexiAllowance: number }; basicSalary: number; hra: number; conveyance: number; medicalAllowance: number; flexiAllowance: number }) {
    const f = r.fullMonthly;
    const fullSum = f.basicSalary + f.hra + f.conveyance + f.medicalAllowance + f.flexiAllowance;
    const paidSum = r.basicSalary + r.hra + r.conveyance + r.medicalAllowance + r.flexiAllowance;
    return {
        fullBasic: f.basicSalary, fullHra: f.hra, fullConveyance: f.conveyance, fullMedical: f.medicalAllowance, fullFlexi: f.flexiAllowance,
        lopAmount: Math.max(0, Math.round((fullSum - paidSum) * 100) / 100),
    };
}
