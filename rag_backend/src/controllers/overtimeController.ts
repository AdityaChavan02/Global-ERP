import { managementEmpnos } from "../utils/managementScope";
import { Request, Response } from "express";
import prisma from "../prisma/client";
import { AuditService } from "../services/audit.service";
import { recalcAfterOvertimeChange } from "./payslipController";
import { PolicyConfigService } from "../services/policyConfig.service";
import { parseFullOvertimeDays } from "../utils/payrollRules";

const fullDayMap = async () => parseFullOvertimeDays(await PolicyConfigService.get<string>("payroll.overtime.full_days"));

/** Who gets overtime: finance switches it on person by person. Company payroll only: contract workers are paid from their attendance sheet. */
const onCompanyPayroll = { contractorId: null, employmentType: { not: "CONTRACTOR_LABOR" as never }, status: { not: "EXITED" as never }, deletedAt: null };

export const listOvertime = async (_req: Request, res: Response) => {
    const rows = await prisma.employee.findMany({
        where: { ...onCompanyPayroll, EMPNO: { notIn: await managementEmpnos() } },
        select: { EMPNO: true, name: true, department: true, overtimeEligible: true, overtimeThresholdHours: true },
        orderBy: { name: "asc" },
    });
    const full = await fullDayMap();
    return res.json({ success: true, data: rows.map((r) => ({ empNo: r.EMPNO, name: r.name, department: r.department, enabled: r.overtimeEligible, afterHours: r.overtimeThresholdHours, fullDay: full.get(r.EMPNO) ?? 0 })) });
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
    // The weekday on which every hour is overtime (0 = none). Left alone when not sent.
    const fullDay = req.body?.fullDay;
    if (Number.isInteger(fullDay) && fullDay >= 0 && fullDay <= 7) {
        const full = await fullDayMap();
        if (fullDay) full.set(empNo, fullDay); else full.delete(empNo);
        const user = (req as { user?: { id?: number; name?: string } }).user;
        await PolicyConfigService.set("payroll.overtime.full_days", [...full].map(([e, d]) => `${e}:${d}`).join(","), { userId: user?.id, actorLabel: user?.name });
    }
    // This month's saved payslip follows at once, unless payroll for the month is already confirmed.
    const now = new Date();
    await recalcAfterOvertimeChange(empNo, now.getMonth() + 1, now.getFullYear());
    // Earlier saved payslips are left as they are; say which still carry overtime.
    const stillCarrying = enabled ? [] : await prisma.payslip.findMany({ where: { empNo, overtime: { gt: 0 } }, select: { payMonth: true, payYear: true }, orderBy: [{ payYear: "desc" }, { payMonth: "desc" }] });
    return res.json({ success: true, stillCarrying });
};
