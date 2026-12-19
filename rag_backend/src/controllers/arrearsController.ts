import { managementEmpnos } from "../utils/managementScope";
import { peopleInScope } from "../utils/headScope";
import { Response } from "express";
import prisma from "../prisma/client";
import { HrmsRequest } from "../middleware/rbac";
import { arrearsLedger, clearArrearsCache, ARREARS_START } from "../services/arrears.service";
import { getLeaveSheet } from "../services/leaveSheet.service";
import { markPayrollDirty } from "../services/payrollRefreshQueue";

// GET /attendance/arrears?month=&year= : weekly-off days worked, used and left, for the financial year.
export const getArrearsController = async (req: HrmsRequest, res: Response) => {
    try {
        const now = new Date();
        const month = Number(req.query.month) || now.getMonth() + 1;
        const year = Number(req.query.year) || now.getFullYear();
        const employees = await prisma.employee.findMany({
            where: {
                OR: [{ status: "ACTIVE" }, { exitDate: { gte: new Date(year, month - 1, 1) } }],
                contractorId: null,
                EMPNO: { notIn: await managementEmpnos() },
                NOT: { employmentType: "CONTRACTOR_LABOR" },
            },
            select: { EMPNO: true, name: true, department: true },
        });
        const ledger = await arrearsLedger(employees.map((e) => e.EMPNO), year, month, now);
        const credits = await prisma.arrearCredit.findMany({
            where: { workDate: { gte: new Date(ARREARS_START.year, ARREARS_START.month - 1, 1) } },
            orderBy: { workDate: "asc" },
        });
        const rows = employees
            .map((e) => {
                const p = ledger.get(e.EMPNO);
                if (!p) return null;
                return { empNo: e.EMPNO, name: e.name.trim(), department: e.department, ...p.current, months: p.months };
            })
            .filter(Boolean)
            .sort((a: any, b: any) => (b.closing + b.earned) - (a.closing + a.earned) || a.name.localeCompare(b.name));
        return res.json({
            success: true,
            month, year,
            financialYear: `from ${["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][ARREARS_START.month - 1]} ${ARREARS_START.year}`,
            rows,
            credits: credits.map((c) => ({
                id: c.id, employeeId: c.employeeId, workDate: c.workDate.toISOString().slice(0, 10), days: c.days, note: c.note,
            })),
        });
    } catch (e: any) {
        console.error("arrears ledger failed:", e);
        return res.status(500).json({ success: false, message: e.message || "We couldn't load arrears just now. Please try again in a moment." });
    }
};

// POST /attendance/arrears/credits : HR records weekly-off work that is not on the attendance register.
export const addArrearCreditController = async (req: HrmsRequest, res: Response) => {
    const { employeeId, workDate, days, note } = req.body ?? {};
    const d = Number(days);
    if (!employeeId || !workDate || !(d > 0) || d > 31) {
        return res.status(400).json({ success: false, message: "Please add employee, date and a number of days between 0 and 31." });
    }
    const when = new Date(String(workDate));
    if (Number.isNaN(when.getTime())) return res.status(400).json({ success: false, message: "Please check date and try again." });
    const emp = await prisma.employee.findUnique({ where: { EMPNO: String(employeeId) }, select: { EMPNO: true } });
    if (!emp) return res.status(404).json({ success: false, message: "Employee not found." });
    const row = await prisma.arrearCredit.create({
        data: { employeeId: emp.EMPNO, workDate: when, days: d, note: note ? String(note).slice(0, 300) : null, createdBy: req.user?.id ?? null },
    });
    clearArrearsCache();
    markPayrollDirty([emp.EMPNO], when);
    return res.status(201).json({ success: true, data: row });
};

export const deleteArrearCreditController = async (req: HrmsRequest, res: Response) => {
    const row = await prisma.arrearCredit.findUnique({ where: { id: String(req.params.id) } });
    if (!row) return res.status(404).json({ success: false, message: "We couldn't find entry. It may have been moved or removed." });
    await prisma.arrearCredit.delete({ where: { id: row.id } });
    clearArrearsCache();
    markPayrollDirty([row.employeeId], row.workDate);
    return res.json({ success: true });
};

// GET /leave/sheet?fy=2026 : the HR leave sheet (generated, utilised, previous year, balance).
export const getLeaveSheetController = async (req: HrmsRequest, res: Response) => {
    try {
        const fy = req.query.fy ? Number(req.query.fy) : undefined;
        const all = await getLeaveSheet(Number.isFinite(fy as number) ? fy : undefined);
        const mine = await peopleInScope(req, "leave");
        // A department head gets their own people, with totals for just them.
        const rows = mine ? all.rows.filter((r) => mine.has(r.empNo)) : all.rows;
        const sum = (pick: (r: (typeof rows)[number]) => number) => Math.round(rows.reduce((a, r) => a + pick(r), 0) * 100) / 100;
        const data = mine ? { ...all, rows, totals: { generated: all.months.map((_, i) => sum((r) => r.generated[i] ?? 0)), generatedTotal: sum((r) => r.generatedTotal), utilised: all.months.map((_, i) => sum((r) => r.utilised[i] ?? 0)), utilisedTotal: sum((r) => r.utilisedTotal), balance: sum((r) => r.balance) } } : all;
        return res.json({ success: true, data });
    } catch (e: any) {
        console.error("leave sheet failed:", e);
        return res.status(500).json({ success: false, message: e.message || "We couldn't load the leave sheet just now. Please try again in a moment." });
    }
};
