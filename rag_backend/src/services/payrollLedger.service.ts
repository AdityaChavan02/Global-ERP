import { computeLeaveDays } from "./leaveApplication.service";
import prisma from "../prisma/client";
import { arrearsLedger, ArrearsMonth } from "./arrears.service";
import { PolicyConfigService } from "./policyConfig.service";

/**
 * Loss-of-pay order. Days a person lost in a month (absences, half days cut for lateness, weekly
 * offs lost to the sandwich rule) are made good in this order:
 *   1. arrears (weekly offs worked) are used first;
 *   2. then earned leave: the casual-leave balance is reduced by the days adjusted;
 *   3. only what is still left is loss of pay.
 * The leave balance is a running figure: previous year brought forward + leave generated each
 * month - leave taken - leave adjusted against lost days. It never goes below zero through
 * adjustment (a person with no leave left is simply on loss of pay).
 *
 * Months that HR keyed in on the leave sheet (April to October 2026) already carry the leave HR
 * used that month; that figure counts as used against the days lost, and anything still lost is
 * adjusted from the balance that is left. Other months use the approved leave in the register and
 * then adjust automatically from the balance.
 */

export interface LeaveMonthIn {
    year: number;
    month: number;
    generated: number;
    /** Leave used that month as keyed on the HR sheet, or null when the month has no sheet entry. */
    entryUtilised: number | null;
    /** Approved leave days in the register that month (used when there is no sheet entry). */
    leaveDays: number;
    /** Days lost this month after arrears were used. */
    lostAfterArrears: number;
    /**
     * Whether lost days still uncovered are adjusted from the balance in a month that HR keyed on the sheet.
     * False freezes such a month at HR's own figures. Months with no sheet entry always adjust.
     */
    autoAdjust?: boolean;
}

export interface LeaveMonthOut {
    year: number;
    month: number;
    opening: number;
    generated: number;
    /** Leave taken that month (sheet figure, or approved leave). */
    taken: number;
    /** Lost days made good from the leave balance this month. */
    adjusted: number;
    closing: number;
    /** Everything counted as leave used this month: taken plus adjusted (the sheet figure already includes the adjusted days). */
    used: number;
    /** Loss of pay left after arrears and leave. */
    lop: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Pure: runs the leave balance month by month. */
export function runLeaveLedger(opening: number, months: LeaveMonthIn[]): LeaveMonthOut[] {
    const out: LeaveMonthOut[] = [];
    let bal = opening;
    for (const m of months) {
        const open = bal;
        bal += m.generated;
        const lost = Math.max(0, m.lostAfterArrears);
        let taken: number;
        let adjusted: number;
        let used: number;
        if (m.entryUtilised !== null) {
            // HR's sheet figure counts as leave already used against this month's lost days; anything still
            // lost after that is adjusted from what is left of the balance, as in any other month.
            taken = m.entryUtilised;
            bal -= taken;
            const coveredBySheet = Math.min(taken, lost);
            const extra = m.autoAdjust === false ? 0 : Math.min(lost - coveredBySheet, Math.max(0, bal));
            bal -= extra;
            adjusted = coveredBySheet + extra;
            used = taken + extra;
        } else {
            taken = m.leaveDays;
            bal -= taken;
            adjusted = m.autoAdjust === false ? 0 : Math.min(lost, Math.max(0, bal));
            bal -= adjusted;
            used = taken + adjusted;
        }
        out.push({
            year: m.year, month: m.month, opening: r2(open), generated: r2(m.generated),
            taken: r2(taken), adjusted: r2(adjusted), closing: r2(bal), lop: r2(lost - adjusted),
            used: r2(used),
        });
    }
    return out;
}

/**
 * First month the system adjusts lost days from the leave balance on its own. Earlier months (the ones
 * HR keyed on the leave sheet, April to November 2026) are kept at HR's figures, so the balances HR
 * entered stay exactly as they are.
 */
export const AUTO_ADJUST_FROM = { year: 2026, month: 12 };

/** The leave sheet starts in April 2026, the start of the financial year it was kept for. */
export const LEAVE_START = { year: 2026, month: 4 };

export interface PayrollPosition {
    empNo: string;
    arrears: ArrearsMonth;
    leave: LeaveMonthOut;
    /** Previous year brought forward + leave generated so far this financial year. */
    leaveEarnedToDate: number;
    /** Every month of the leave ledger, oldest first (for the leave sheet). */
    leaveMonths: LeaveMonthOut[];
    /** Days lost this month after arrears and leave. */
    lop: number;
}

export async function payrollLedger(
    empnos: string[],
    year: number,
    month: number,
    today: Date = new Date(),
): Promise<Map<string, PayrollPosition>> {
    const arrears = await arrearsLedger(empnos, year, month, today);
    const leaveAdjustOn = (await PolicyConfigService.get<boolean>("payroll.leave_adjustment.enabled")) !== false;

    const periods: { y: number; m: number }[] = [];
    for (let y = LEAVE_START.year, m = LEAVE_START.month; ; m++) {
        if (m === 13) { m = 1; y++; }
        if (y > year || (y === year && m > month)) break;
        periods.push({ y, m });
    }

    const [entries, logs, balances] = await Promise.all([
        prisma.leaveMonthEntry.findMany({ where: { employeeId: { in: empnos } } }),
        prisma.leaveAccrualLog.findMany({
            where: { employeeId: { in: empnos }, leaveType: "CL", reason: { startsWith: "monthly_accrual:" } },
            select: { employeeId: true, reason: true, amount: true },
        }),
        prisma.leaveBalance.findMany({ where: { employeeId: { in: empnos }, leaveType: "CL" }, select: { employeeId: true, carriedForward: true } }),
    ]);
    const entryOf = new Map(entries.map((e) => [`${e.employeeId}|${e.fyStart}|${e.month}`, e]));
    const genLog = new Map<string, number>();
    for (const l of logs) {
        const ym = l.reason.slice("monthly_accrual:".length);
        genLog.set(`${l.employeeId}|${ym}`, (genLog.get(`${l.employeeId}|${ym}`) ?? 0) + l.amount);
    }
    const cf = new Map(balances.map((b) => [b.employeeId, b.carriedForward]));

    const result = new Map<string, PayrollPosition>();
    for (const [empNo, pos] of arrears) {
        const arrByKey = new Map(pos.months.map((a) => [`${a.year}-${a.month}`, a]));
        const ins: LeaveMonthIn[] = periods.map((p) => {
            const fyStart = p.m >= 4 ? p.y : p.y - 1;
            const entry = entryOf.get(`${empNo}|${fyStart}|${p.m}`);
            const a = arrByKey.get(`${p.y}-${p.m}`);
            const ym = `${p.y}-${String(p.m).padStart(2, "0")}`;
            return {
                year: p.y,
                month: p.m,
                generated: entry ? entry.generated : (genLog.get(`${empNo}|${ym}`) ?? 0),
                entryUtilised: entry ? entry.utilised : null,
                leaveDays: a?.leaveDays ?? 0,
                lostAfterArrears: a ? a.absences - a.adjusted : 0,
                autoAdjust: leaveAdjustOn && (!entry || p.y > AUTO_ADJUST_FROM.year || (p.y === AUTO_ADJUST_FROM.year && p.m >= AUTO_ADJUST_FROM.month)),
            };
        });
        const outs = runLeaveLedger(cf.get(empNo) ?? 0, ins);
        const cur = outs[outs.length - 1];
        // Earned to date: balance brought into this financial year + leave generated since April.
        const fyFirst = outs.find((o) => o.month === 4 && (o.year === year || o.year === year - 1) && (month >= 4 ? o.year === year : o.year === year - 1)) ?? outs[0];
        const fyOutsAll = outs.slice(outs.indexOf(fyFirst));
        const earnedToDate = r2(fyFirst.opening + fyOutsAll.reduce((a, o) => a + o.generated, 0));
        result.set(empNo, { empNo, arrears: pos.current, leave: cur, leaveEarnedToDate: earnedToDate, leaveMonths: outs, lop: r2(cur.lop + (pos.current.unpaidDays ?? 0)) });
    }
    return result;
}

let lastSyncAt = 0;

/**
 * Keeps the stored casual-leave balance in step with the ledger, so the leave-apply checks see the days
 * already adjusted against lost days. Only `used` is rewritten (previous year and generated stay as they are).
 * Throttled: attendance changes call this often.
 */
export async function syncLeaveBalancesFromLedger(now: Date = new Date(), force = false, onlyEmpNos?: string[]): Promise<number> {
    if (!force && Date.now() - lastSyncAt < 5 * 60_000) return 0;
    lastSyncAt = Date.now();
    const emps = await prisma.employee.findMany({
        where: { status: "ACTIVE", deletedAt: null, contractorId: null, NOT: { employmentType: "CONTRACTOR_LABOR" }, ...(onlyEmpNos ? { EMPNO: { in: onlyEmpNos } } : {}) },
        select: { EMPNO: true },
    });
    const ids = emps.map((e) => e.EMPNO);
    const ledger = await payrollLedger(ids, now.getFullYear(), now.getMonth() + 1, now);
    const rows = await prisma.leaveBalance.findMany({ where: { employeeId: { in: ids }, leaveType: "CL" } });
    // The ledger counts leave only up to today. Approved leave still to come stays deducted, or the days could be taken twice.
    const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    const ahead = new Map<string, number>();
    for (const a of await prisma.leaveApplication.findMany({ where: { employeeId: { in: ids }, leaveType: "CL", status: "APPROVED", endDate: { gt: today } } })) {
        const from = a.startDate > today ? a.startDate : new Date(today.getTime() + 86_400_000);
        ahead.set(a.employeeId, (ahead.get(a.employeeId) ?? 0) + computeLeaveDays(from, a.endDate, a.halfDay));
    }
    let changed = 0;
    for (const b of rows) {
        const pos = ledger.get(b.employeeId);
        if (!pos) continue;
        const used = Math.max(0, r2(b.accrued + b.carriedForward - pos.leave.closing + (ahead.get(b.employeeId) ?? 0)));
        if (Math.abs(used - b.used) > 0.001) {
            await prisma.leaveBalance.update({ where: { id: b.id }, data: { used } });
            changed++;
        }
    }
    return changed;
}
