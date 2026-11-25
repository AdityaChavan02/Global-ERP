import { Response } from "express";
import prisma from "../prisma/client";
import { HrmsRequest } from "../middleware/rbac";
import { payrollLevelFor } from "../utils/areaAccess";
import { loadCtcPolicy } from "../services/payrollPolicy.service";
import { structureForCtc, CtcBreakup } from "../services/salaryStructure.service";
import { calculatePayslip } from "../utils/payroll/payslipCalculator";
import { renderPayslipPdf } from "../services/payslipPdf.service";

/**
 * One calculation for every screen. The employee master preview, the sample payslip and the saved salary structure all
 * come from structureForCtc, so the figures on screen are the figures payroll will use. Money is for finance and the
 * director only.
 */

const ctcFrom = (v: unknown) => Math.round(Number(String(v ?? "").replace(/[^\d.]/g, "")));
const monthly = (n: number) => Math.round((n / 12) * 100) / 100;

async function moneyAccess(req: HrmsRequest, res: Response): Promise<boolean> {
    if (await payrollLevelFor(req)) return true;
    res.status(403).json({ success: false, message: "Salary and payroll figures are available to the finance department only." });
    return false;
}

function monthlyView(b: CtcBreakup) {
    return {
        basic: monthly(b.basicAnnual), hra: monthly(b.hraAnnual), conveyance: monthly(b.conveyanceAnnual), medical: monthly(b.medicalAnnual),
        flexi: monthly(b.flexiAnnual), gross: monthly(b.grossAnnual), pf: monthly(b.pfEmployeeAnnual), pfEmployer: monthly(b.pfEmployerAnnual),
        pt: monthly(b.ptAnnual), esi: monthly(b.esiEmployeeAnnual), tds: 0,
        totalDeductions: monthly(b.pfEmployeeAnnual + b.ptAnnual + b.esiEmployeeAnnual), net: monthly(b.netAnnual),
    };
}

/** GET /api/payroll-calc/policy - the rates and ceilings in force (not personal data). */
export const getPolicy = async (_req: HrmsRequest, res: Response) => res.json({ success: true, policy: await loadCtcPolicy() });

/** POST /api/payroll-calc/structure-preview  { empNo, ctc } */
export const structurePreview = async (req: HrmsRequest, res: Response) => {
    if (!(await moneyAccess(req, res))) return;
    const empNo = String(req.body?.empNo ?? "");
    const ctc = ctcFrom(req.body?.ctc);
    if (!empNo || !(ctc > 0)) return res.status(400).json({ success: false, message: "Enter the annual CTC." });
    try {
        const { breakup, basis } = await structureForCtc(empNo, ctc);
        return res.json({ success: true, basis, monthly: monthlyView(breakup), annual: breakup });
    } catch (e: any) {
        return res.status(400).json({ success: false, message: e?.message || "Could not work this out." });
    }
};

/** POST /api/payroll-calc/sample-payslip  { empNo, ctc } - a full month with no loss of pay, drawn by the server. */
export const samplePayslip = async (req: HrmsRequest, res: Response) => {
    if (!(await moneyAccess(req, res))) return;
    const empNo = String(req.body?.empNo ?? "");
    const ctc = ctcFrom(req.body?.ctc);
    if (!empNo || !(ctc > 0)) return res.status(400).json({ success: false, message: "Enter the annual CTC." });
    try {
        const emp = await prisma.employee.findUnique({ where: { EMPNO: empNo }, select: { name: true, designation: true, department: true, dateOfJoining: true, bankName: true, panNo: true, uanNumber: true } });
        if (!emp) return res.status(404).json({ success: false, message: "Employee not found." });
        const { breakup } = await structureForCtc(empNo, ctc);
        const policy = await loadCtcPolicy();
        const now = new Date();
        const month = now.getMonth() + 1, year = now.getFullYear();
        const totalDays = new Date(year, month, 0).getDate();
        const m = monthlyView(breakup);
        const r = calculatePayslip(ctc, totalDays, 0, { empNo, employeeName: emp.name, designation: emp.designation ?? "", department: emp.department ?? "" }, month, year, {
            structure: { basic: m.basic, hra: m.hra, conveyance: m.conveyance, medical: m.medical, flexi: m.flexi, gross: m.gross, pt: m.pt, pfEnabled: breakup.pfEmployeeAnnual > 0, esiEmployee: m.esi, esiEmployer: monthly(breakup.esiEmployerAnnual) },
            ctcPolicy: policy, pfPolicy: policy.pf, esiRates: { employee: policy.esiEmployeePercent, employer: policy.esiEmployerPercent },
            payPolicy: { esiCeiling: policy.esiCeilingMonthly, ptMonthly: m.pt },
        });
        const pdf = await renderPayslipPdf({
            employeeName: emp.name, empNo, designation: emp.designation, department: emp.department,
            dateOfJoining: emp.dateOfJoining ? emp.dateOfJoining.toISOString().slice(0, 10) : null, bankName: emp.bankName, pan: null, uan: emp.uanNumber,
            payMonth: month, payYear: year, totalDays, paidDays: r.paidDays, lopDays: 0, workedDays: r.workedDays, holidayDays: 0, weeklyOffDays: 0,
            basicSalary: r.basicSalary, hra: r.hra, conveyance: r.conveyance, medicalAllowance: r.medicalAllowance, flexiAllowance: r.flexiAllowance,
            grossEarnings: r.grossEarnings, epf: r.epf, esi: r.esi, pt: r.pt, tds: r.tds, totalDeductions: r.totalDeductions, netPayable: r.netPayable,
        });
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("Content-Disposition", 'inline; filename="sample-payslip.pdf"');
        return res.send(pdf);
    } catch (e: any) {
        console.error("[payroll-calc] sample payslip failed:", e);
        return res.status(400).json({ success: false, message: e?.message || "Could not draw the payslip." });
    }
};
