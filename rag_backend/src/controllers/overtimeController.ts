import { Request, Response } from "express";
import prisma from "../prisma/client";
import { AuditService } from "../services/audit.service";
import { recalcAfterOvertimeChange } from "./payslipController";

/** Who gets overtime: finance switches it on person by person. Company payroll only: contract workers are paid from their attendance sheet. */
const onCompanyPayroll = { contractorId: null, employmentType: { not: "CONTRACTOR_LABOR" as never }, status: { not: "EXITED" as never }, deletedAt: null };

export const listOvertime = async (_req: Request, res: Response) => {
    const rows = await prisma.employee.findMany({
        where: onCompanyPayroll,
        select: { EMPNO: true, name: true, department: true, overtimeEligible: true, overtimeThresholdHours: true },
        orderBy: { name: "asc" },
    });
    return res.json({ success: true, data: rows.map((r) => ({ empNo: r.EMPNO, name: r.name, department: r.department, enabled: r.overtimeEligible, afterHours: r.overtimeThresholdHours })) });
};

export const setOvertime = async (req: Request, res: Response) => {
    const empNo = String(req.params.empNo);
    const enabled = req.body?.enabled === true;
    const afterHours = Number(req.body?.afterHours);
    if (enabled && !(afterHours > 0 && afterHours <= 24)) return res.status(400).json({ success: false, message: "Enter the hours a day after which overtime starts." });
    const emp = await prisma.employee.findFirst({ where: { ...onCompanyPayroll, EMPNO: empNo }, select: { overtimeEligible: true, overtimeThresholdHours: true } });
    if (!emp) return res.status(404).json({ success: false, message: "This person is not on the company payroll." });
    await prisma.employee.update({ where: { EMPNO: empNo }, data: { overtimeEligible: enabled, ...(enabled ? { overtimeThresholdHours: afterHours } : {}) } });
    await AuditService.logAction({
        userId: (req as { user?: { id?: number } }).user?.id, action: enabled ? "Switched overtime on" : "Switched overtime off", moduleName: "HRMS.Payroll", targetEmpno: empNo,
        previousValue: { enabled: emp.overtimeEligible, afterHours: emp.overtimeThresholdHours }, newValue: { enabled, afterHours: enabled ? afterHours : null },
    });
    // This month's saved payslip follows at once, unless payroll for the month is already confirmed.
    const now = new Date();
    await recalcAfterOvertimeChange(empNo, now.getMonth() + 1, now.getFullYear());
    // Earlier saved payslips are left as they are; say which still carry overtime.
    const stillCarrying = enabled ? [] : await prisma.payslip.findMany({ where: { empNo, overtime: { gt: 0 } }, select: { payMonth: true, payYear: true }, orderBy: [{ payYear: "desc" }, { payMonth: "desc" }] });
    return res.json({ success: true, stillCarrying });
};
