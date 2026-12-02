import { Request, Response } from "express";
import { markPayrollDirty } from "../services/payrollRefreshQueue";
import prisma from "../prisma/client";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";
import { advanceAccount, advanceAccounts, recordRepayment } from "../services/advanceAccount.service";
import { AuditService } from "../services/audit.service";

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

/**
 * Advance recoveries for one month: every active employee, with the amount
 * recovered from that month's pay (0 when none is set). HR only.
 */
export const getAdvanceDeductions = async (req: Request, res: Response) => {
    try {
        const month = String(req.query.month ?? "");
        if (!MONTH_RE.test(month)) {
            return res.status(400).json({ success: false, message: "month must be YYYY-MM." });
        }
        const employees = await prisma.employee.findMany({
            where: { status: "ACTIVE", deletedAt: null, contractorId: null },
            select: { EMPNO: true, name: true, department: true, designation: true, employeeClass: true },
            orderBy: { EMPNO: "asc" },
        });
        const rows = await prisma.salaryAdvanceDeduction.findMany({
            where: { month, organizationId: DEFAULT_ORG_ID },
            select: { employeeId: true, amount: true, note: true, deductFromPayslip: true },
        });
        const byEmp = new Map(rows.map((r) => [r.employeeId, r]));
        const accounts = await advanceAccounts(employees.map((e) => e.EMPNO));
        const data = employees.map((e) => ({
            left: accounts.get(e.EMPNO)?.left ?? 0,
            empNo: e.EMPNO,
            name: e.name,
            department: e.department ?? "",
            designation: e.designation ?? "",
            employeeClass: e.employeeClass ?? "",
            amount: byEmp.get(e.EMPNO)?.amount ?? 0,
            note: byEmp.get(e.EMPNO)?.note ?? "",
            deductFromPayslip: byEmp.get(e.EMPNO)?.deductFromPayslip ?? false,
        }));
        return res.status(200).json({ success: true, data });
    } catch (error) {
        console.error("Advance deductions load error:", error);
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
};

/** Save the advance amounts for a month. Only the rows sent are changed. */
export const saveAdvanceDeductions = async (req: Request & { user?: { id?: string } }, res: Response) => {
    try {
        const { month, items } = req.body as {
            month?: string;
            items?: Array<{ empNo?: string; amount?: number; note?: string; deductFromPayslip?: boolean }>;
        };
        if (!month || !MONTH_RE.test(month)) {
            return res.status(400).json({ success: false, message: "month must be YYYY-MM." });
        }
        if (!Array.isArray(items)) {
            return res.status(400).json({ success: false, message: "items must be a list." });
        }
        const clean = items.map((i) => ({
            empNo: String(i.empNo ?? "").trim(),
            amount: Number(i.amount ?? 0),
            note: (i.note ?? "").toString().trim().slice(0, 200),
            deduct: i.deductFromPayslip === true,
        }));
        if (clean.some((i) => !i.empNo || !Number.isFinite(i.amount) || i.amount < 0)) {
            return res.status(400).json({ success: false, message: "Each advance needs an employee and an amount of zero or more." });
        }
        const updatedBy = req.user?.id ?? null;
        await prisma.$transaction(
            clean.map((i) =>
                prisma.salaryAdvanceDeduction.upsert({
                    where: { employeeId_month: { employeeId: i.empNo, month } },
                    create: { employeeId: i.empNo, month, amount: i.amount, note: i.note || null, deductFromPayslip: i.deduct && i.amount > 0, updatedBy, organizationId: DEFAULT_ORG_ID },
                    update: { amount: i.amount, note: i.note || null, deductFromPayslip: i.deduct && i.amount > 0, updatedBy },
                }),
            ),
        );
        markPayrollDirty(clean.map((i) => i.empNo), { month: Number(month.slice(5, 7)), year: Number(month.slice(0, 4)) });
        return res.status(200).json({ success: true, saved: clean.length });
    } catch (error) {
        console.error("Advance deductions save error:", error);
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
};

export const getAdvanceAccount = async (req: Request, res: Response) => {
    return res.status(200).json({ success: true, data: await advanceAccount(String(req.params.empNo)) });
};

/** A person sees their own account. */
export const getMyAdvanceAccount = async (req: Request & { user?: { employee_id?: string } }, res: Response) => {
    const me = req.user?.employee_id;
    if (!me) return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
    return res.status(200).json({ success: true, data: await advanceAccount(me) });
};

export const addAdvanceRepayment = async (req: Request & { user?: { id?: number; employee_id?: string } }, res: Response) => {
    const empNo = String(req.params.empNo);
    const amount = Number(req.body?.amount);
    const paidOn = String(req.body?.paidOn ?? "");
    const note = String(req.body?.note ?? "").trim().slice(0, 200);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(paidOn) || Number.isNaN(Date.parse(paidOn))) return res.status(400).json({ success: false, message: "Choose the date it was paid back." });
    const account = await advanceAccount(empNo);
    if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ success: false, message: "Enter the amount paid back." });
    if (amount > account.left) return res.status(400).json({ success: false, message: `Only Rs. ${account.left.toLocaleString("en-IN")} is left to repay.` });
    await recordRepayment(empNo, amount, paidOn, note, req.user?.employee_id ?? null);
    await AuditService.logAction({ userId: req.user?.id, action: "Recorded an advance repayment", moduleName: "HRMS.Payroll", targetEmpno: empNo, newValue: { amount, paidOn, note } });
    return res.status(201).json({ success: true, data: await advanceAccount(empNo) });
};
