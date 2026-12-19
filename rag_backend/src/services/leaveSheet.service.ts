import { managementEmpnos } from "../utils/managementScope";
import prisma from "../prisma/client";
import { financialYearStart, fyLabel } from "./arrears.service";
import { payrollLedger } from "./payrollLedger.service";

/**
 * The HR leave sheet: for every person, leave generated and utilised month by month across the
 * financial year (April to March), the previous year's leave brought forward, and the balance.
 *
 *   balance = previous year + generated this year - utilised this year
 *
 * Months HR entered by hand (imported from the sheet) come from hr_leave_month_entries. Months with
 * no entry are worked out from the monthly accrual log (generated) and approved casual-leave
 * applications (utilised), so the sheet keeps filling itself in as the year goes on.
 */

export interface LeaveSheetRow {
    empNo: string;
    name: string;
    department: string | null;
    joiningDate: string | null;
    /** Years since joining, one decimal (the sheet's "working year"). */
    workingYears: number | null;
    /** April to March, 12 values. */
    generated: number[];
    generatedTotal: number;
    utilised: number[];
    utilisedTotal: number;
    previousYearLabel: string;
    previousYear: number;
    thisYearLabel: string;
    thisYear: number;
    previousPlusThis: number;
    balance: number;
}

export interface LeaveSheet {
    fyStart: number;
    fyLabel: string;
    /** Calendar months in sheet order, April first. */
    months: { year: number; month: number; label: string }[];
    rows: LeaveSheetRow[];
    totals: { generated: number[]; generatedTotal: number; utilised: number[]; utilisedTotal: number; balance: number };
}

const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const r2 = (n: number) => Math.round(n * 100) / 100;
const FY_MONTHS = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3];

export async function getLeaveSheet(fyStartIn?: number, today: Date = new Date()): Promise<LeaveSheet> {
    const fyStart = fyStartIn ?? financialYearStart(today.getFullYear(), today.getMonth() + 1);
    const months = FY_MONTHS.map((m) => ({ year: m >= 4 ? fyStart : fyStart + 1, month: m, label: MONTH_LABELS[m - 1] }));

    const employees = await prisma.employee.findMany({
        where: { status: "ACTIVE", deletedAt: null, contractorId: null, EMPNO: { notIn: await managementEmpnos() }, NOT: { employmentType: "CONTRACTOR_LABOR" } },
        select: { EMPNO: true, name: true, department: true, dateOfJoining: true },
    });
    employees.sort((a, b) => a.EMPNO.localeCompare(b.EMPNO, undefined, { numeric: true }));
    const empnos = employees.map((e) => e.EMPNO);

    const fyFrom = new Date(fyStart, 3, 1);
    const fyTo = new Date(fyStart + 1, 3, 1);
    const [entries, balances, logs, applications] = await Promise.all([
        prisma.leaveMonthEntry.findMany({ where: { fyStart, employeeId: { in: empnos } } }),
        prisma.leaveBalance.findMany({ where: { employeeId: { in: empnos }, leaveType: "CL" }, select: { employeeId: true, carriedForward: true } }),
        prisma.leaveAccrualLog.findMany({
            where: { employeeId: { in: empnos }, leaveType: "CL", reason: { startsWith: "monthly_accrual:" } },
            select: { employeeId: true, reason: true, amount: true },
        }),
        prisma.leaveApplication.findMany({
            where: { employeeId: { in: empnos }, leaveType: "CL", status: "APPROVED", startDate: { lt: fyTo }, endDate: { gte: fyFrom } },
            select: { employeeId: true, startDate: true, endDate: true, halfDay: true },
        }),
    ]);

    const entryKey = (e: string, m: number) => `${e}|${m}`;
    const entryMap = new Map(entries.map((e) => [entryKey(e.employeeId, e.month), e]));
    const cfByEmp = new Map(balances.map((b) => [b.employeeId, b.carriedForward]));

    const genFromLogs = new Map<string, number>();
    for (const l of logs) {
        const ym = l.reason.slice("monthly_accrual:".length); // YYYY-MM
        const [y, mo] = ym.split("-").map(Number);
        const mk = months.find((m) => m.year === y && m.month === mo);
        if (!mk) continue;
        const k = entryKey(l.employeeId, mo);
        genFromLogs.set(k, (genFromLogs.get(k) ?? 0) + l.amount);
    }

    const usedFromApps = new Map<string, number>();
    for (const a of applications) {
        const start = new Date(a.startDate);
        const end = new Date(a.endDate);
        for (let d = new Date(start.getFullYear(), start.getMonth(), start.getDate()); d <= end; d.setDate(d.getDate() + 1)) {
            if (d < fyFrom || d >= fyTo) continue;
            const k = entryKey(a.employeeId, d.getMonth() + 1);
            usedFromApps.set(k, (usedFromApps.get(k) ?? 0) + (a.halfDay ? 0.5 : 1));
        }
    }

    // Months with no sheet entry: leave used = approved leave + days adjusted against lost days (the leave ledger).
    const lastIdx = months.reduce((acc, m, i) => ((m.year < today.getFullYear() || (m.year === today.getFullYear() && m.month <= today.getMonth() + 1)) ? i : acc), -1);
    const ledger = lastIdx >= 0 ? await payrollLedger(empnos, months[lastIdx].year, months[lastIdx].month, today).catch(() => null) : null;

    const rows: LeaveSheetRow[] = employees.map((e) => {
        const generated = months.map((m) => {
            const ent = entryMap.get(entryKey(e.EMPNO, m.month));
            return r2(ent ? ent.generated : (genFromLogs.get(entryKey(e.EMPNO, m.month)) ?? 0));
        });
        const utilised = months.map((m) => {
            const ent = entryMap.get(entryKey(e.EMPNO, m.month));
            const lm = ledger?.get(e.EMPNO)?.leaveMonths.find((o) => o.year === m.year && o.month === m.month);
            return r2(lm ? lm.used : (ent ? ent.utilised : (usedFromApps.get(entryKey(e.EMPNO, m.month)) ?? 0)));
        });
        const generatedTotal = r2(generated.reduce((a, b) => a + b, 0));
        const utilisedTotal = r2(utilised.reduce((a, b) => a + b, 0));
        const previousYear = r2(cfByEmp.get(e.EMPNO) ?? 0);
        const doj = e.dateOfJoining ? new Date(e.dateOfJoining) : null;
        return {
            empNo: e.EMPNO,
            name: e.name.trim(),
            department: e.department,
            joiningDate: doj ? doj.toISOString().slice(0, 10) : null,
            workingYears: doj ? Math.round(((today.getTime() - doj.getTime()) / (365.25 * 86400000)) * 10) / 10 : null,
            generated, generatedTotal, utilised, utilisedTotal,
            previousYearLabel: fyLabel(fyStart - 1),
            previousYear,
            thisYearLabel: fyLabel(fyStart),
            thisYear: generatedTotal,
            previousPlusThis: r2(previousYear + generatedTotal),
            balance: r2(previousYear + generatedTotal - utilisedTotal),
        };
    });

    const colSum = (pick: (r: LeaveSheetRow) => number[]) => months.map((_, i) => r2(rows.reduce((a, r) => a + pick(r)[i], 0)));
    return {
        fyStart,
        fyLabel: fyLabel(fyStart),
        months,
        rows,
        totals: {
            generated: colSum((r) => r.generated),
            generatedTotal: r2(rows.reduce((a, r) => a + r.generatedTotal, 0)),
            utilised: colSum((r) => r.utilised),
            utilisedTotal: r2(rows.reduce((a, r) => a + r.utilisedTotal, 0)),
            balance: r2(rows.reduce((a, r) => a + r.balance, 0)),
        },
    };
}
