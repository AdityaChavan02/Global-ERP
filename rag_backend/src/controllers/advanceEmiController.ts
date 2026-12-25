import { Request, Response } from "express";
import prisma from "../prisma/client";
import { advanceAccount, recordRepayment } from "../services/advanceAccount.service";
import { advanceTabFor, markSeen, whatsNewFor } from "../services/features.service";
import { emiDueIn, emiPaidSoFar, emiPlans, MONTH_RE, saveEmiPlan } from "../services/emi.service";
import { payrollLedger, syncLeaveBalancesFromLedger } from "../services/payrollLedger.service";
import { clearArrearsCache } from "../services/arrears.service";
import { markPayrollDirty } from "../services/payrollRefreshQueue";
import { AuditService } from "../services/audit.service";

type Req = Request & { user?: { id?: number; employee_id?: string } };
const r2 = (n: number) => Math.round(n * 100) / 100;
const nowIst = () => new Date(Date.now() + 5.5 * 3600_000);
const currentMonth = () => { const d = nowIst(); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, key: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}` }; };

/** Rupees one day of pay is worth for this person: their latest payslip's earned pay over the days paid. */
export async function dayRateOf(empNo: string): Promise<number> {
    const p = await prisma.payslip.findFirst({ where: { empNo }, orderBy: [{ payYear: "desc" }, { payMonth: "desc" }] });
    if (!p) return 0;
    if (p.paidDays > 0 && p.grossEarnings > 0) return r2((p.grossEarnings - (p.overtime ?? 0)) / p.paidDays);
    return p.totalDays > 0 ? r2(p.annualCtc / 12 / p.totalDays) : 0;
}

async function position(empNo: string) {
    const c = currentMonth();
    const pos = (await payrollLedger([empNo], c.year, c.month)).get(empNo);
    return { leaveDays: r2(pos?.leave.closing ?? 0), arrearDays: r2(pos?.arrears.closing ?? 0) };
}

const isConfirmed = async (year: number, month: number) => !!(await prisma.payrollConfirmation.findFirst({ where: { payMonth: month, payYear: year }, select: { id: true } }));

async function view(empNo: string) {
    const c = currentMonth();
    const [account, plans, paid, bal, rate, confirmed, ded, choices] = await Promise.all([
        advanceAccount(empNo), emiPlans([empNo]), emiPaidSoFar(empNo), position(empNo), dayRateOf(empNo), isConfirmed(c.year, c.month),
        prisma.salaryAdvanceDeduction.findUnique({ where: { employeeId_month: { employeeId: empNo, month: c.key } } }),
        prisma.$queryRaw<any[]>`select kind, amount, day_rate, status, created_at from hr_advance_choices where employee_id = ${empNo} and month = ${c.key} and status = 'APPLIED'`,
    ]);
    return {
        month: c.key, closed: confirmed, dayRate: rate,
        showAdvance: account.history.length > 0,
        showEmi: plans.length > 0,
        advance: { ...account, salaryThisMonth: ded?.deductFromPayslip ? ded.deductAmount : 0 },
        balances: bal,
        emi: { plans: plans.map((p) => ({ ...p, dueThisMonth: emiDueIn(p, c.key) })), paid, thisMonth: r2(plans.reduce((a, p) => a + emiDueIn(p, c.key), 0)) },
        choices: choices.map((x) => ({ kind: x.kind, amount: Number(x.amount), dayRate: Number(x.day_rate), at: x.created_at })),
    };
}

export const getMyAdvanceEmi = async (req: Req, res: Response) => {
    const me = req.user?.employee_id;
    if (!me) return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
    if (!(await advanceTabFor(me))) return res.status(200).json({ success: true, data: null });
    return res.status(200).json({ success: true, data: await view(me) });
};

/** The person chooses how to pay the advance back this month: rupees from salary, or days of earned leave or arrears. */
export const chooseMyRepayment = async (req: Req, res: Response) => {
    const me = req.user?.employee_id;
    if (!me || !(await advanceTabFor(me))) return res.status(403).json({ success: false, message: "This is not available to you." });
    const kind = String(req.body?.kind ?? "");
    const value = Number(req.body?.value);
    if (!["SALARY", "LEAVE", "ARREAR"].includes(kind) || !Number.isFinite(value) || value < 0) return res.status(400).json({ success: false, message: "Enter a valid amount." });
    const c = currentMonth();
    if (await isConfirmed(c.year, c.month)) return res.status(409).json({ success: false, message: "This month's salary is already confirmed. Choose again next month." });
    const account = await advanceAccount(me);
    const existing = await prisma.salaryAdvanceDeduction.findUnique({ where: { employeeId_month: { employeeId: me, month: c.key } } });
    const salaryNow = existing?.deductFromPayslip ? existing.deductAmount : 0;

    if (kind === "SALARY") {
        const owed = r2(account.left + salaryNow);
        if (value > owed) return res.status(400).json({ success: false, message: `You owe Rs. ${owed.toLocaleString("en-IN")} in all.` });
        await prisma.salaryAdvanceDeduction.upsert({
            where: { employeeId_month: { employeeId: me, month: c.key } },
            update: { deductFromPayslip: value > 0, deductAmount: r2(value), updatedBy: me },
            create: { employeeId: me, month: c.key, amount: 0, deductFromPayslip: value > 0, deductAmount: r2(value), updatedBy: me },
        });
        markPayrollDirty([me], { month: c.month, year: c.year });
        await AuditService.logAction({ userId: req.user?.id, action: "Chose salary deduction for advance", moduleName: "HRMS.Payroll", targetEmpno: me, newValue: { month: c.key, amount: value } });
        return res.status(200).json({ success: true, data: await view(me) });
    }

    // Days of earned leave or arrears. Whole or half days only, once a kind per month.
    const days = value;
    if (!(days > 0) || Math.round(days * 2) !== days * 2) return res.status(400).json({ success: false, message: "Choose whole or half days." });
    const rate = await dayRateOf(me);
    if (!(rate > 0)) return res.status(400).json({ success: false, message: "Your day rate is not known yet. Ask HR." });
    const bal = await position(me);
    const have = kind === "LEAVE" ? bal.leaveDays : bal.arrearDays;
    if (days > have) return res.status(400).json({ success: false, message: `You have ${have} day(s) of ${kind === "LEAVE" ? "earned leave" : "arrears"}.` });
    const amount = r2(days * rate);
    if (amount > account.left) return res.status(400).json({ success: false, message: `That is Rs. ${amount.toLocaleString("en-IN")}, more than the Rs. ${account.left.toLocaleString("en-IN")} pending.` });
    const dup = await prisma.$queryRaw<any[]>`select 1 from hr_advance_choices where employee_id = ${me} and month = ${c.key} and kind = ${kind} and status = 'APPLIED'`;
    if (dup.length) return res.status(409).json({ success: false, message: "You already used this option this month. Ask HR to change it." });

    const id = crypto.randomUUID();
    const today = nowIst().toISOString().slice(0, 10);
    const label = kind === "LEAVE" ? "earned leave" : "arrears";
    const ops: any[] = [
        prisma.$executeRaw`insert into hr_advance_choices (id, employee_id, month, kind, amount, day_rate, status, decided_by, decided_at) values (${id}, ${me}, ${c.key}, ${kind}, ${days}, ${rate}, 'APPLIED', ${me}, now())`,
        prisma.$executeRaw`insert into hr_balance_debits (id, employee_id, kind, month, days, reason, choice_id) values (${crypto.randomUUID()}, ${me}, ${kind}, ${c.key}, ${days}, ${"Against advance"}, ${id})`,
        prisma.$executeRaw`insert into hr_advance_repayments (id, employee_id, paid_on, amount, note, recorded_by) values (${crypto.randomUUID()}, ${me}, ${today}::date, ${amount}, ${`${days} day(s) of ${label} at Rs. ${rate} a day`}, ${me})`,
        kind === "LEAVE"
            ? prisma.leaveBalance.updateMany({ where: { employeeId: me, leaveType: "CL" }, data: { carriedForward: { decrement: days } } })
            : prisma.arrearCredit.create({ data: { employeeId: me, workDate: new Date(Date.UTC(c.year, c.month - 1, 1)), days: -days, note: "Adjusted against salary advance", createdBy: me } }),
    ];
    await prisma.$transaction(ops);
    clearArrearsCache();
    await syncLeaveBalancesFromLedger(new Date(), true, [me]).catch(() => 0);
    markPayrollDirty([me], { month: c.month, year: c.year });
    await AuditService.logAction({ userId: req.user?.id, action: `Used ${label} against advance`, moduleName: "HRMS.Payroll", targetEmpno: me, newValue: { month: c.key, days, amount } });
    return res.status(200).json({ success: true, data: await view(me) });
};

export const getMyFeatures = async (req: Req, res: Response) => {
    const me = req.user?.employee_id;
    if (!me) return res.status(200).json({ success: true, data: { advanceTab: false, whatsNew: [] } });
    return res.status(200).json({ success: true, data: { advanceTab: await advanceTabFor(me), whatsNew: await whatsNewFor(me) } });
};

export const markFeatureSeen = async (req: Req, res: Response) => {
    const me = req.user?.employee_id;
    if (!me || !(await markSeen(me, String(req.body?.id ?? "")))) return res.status(400).json({ success: false, message: "Unknown notice." });
    return res.status(200).json({ success: true });
};

/** HR: every EMI plan, and add or change one. */
export const listEmiPlans = async (_req: Req, res: Response) => res.status(200).json({ success: true, data: await emiPlans() });

export const saveEmi = async (req: Req, res: Response) => {
    const out = await saveEmiPlan({ ...req.body, id: req.params.id || req.body?.id });
    if (typeof out === "string") return res.status(400).json({ success: false, message: out });
    const m = /^(\d{4})-(\d{2})$/.exec(out.startMonth);
    if (m) markPayrollDirty([out.employeeId], { month: Number(m[2]), year: Number(m[1]) });
    await AuditService.logAction({ userId: req.user?.id, action: "Saved an EMI plan", moduleName: "HRMS.Payroll", targetEmpno: out.employeeId, newValue: { lender: out.lender, amount: out.monthlyAmount, from: out.startMonth, active: out.active } });
    return res.status(200).json({ success: true, data: out });
};
void MONTH_RE;
