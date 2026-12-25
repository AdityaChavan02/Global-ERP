import { monthKey, reconciledMonths } from "./reconciledMonths.service";
import prisma from "../prisma/client";
import { buildMonthlyRegister, MonthlyRegister } from "./attendanceRegister.service";
import { PolicyConfigService } from "./policyConfig.service";

/**
 * Arrears: weekly-off days that a person worked (1 for a full day, 0.5 for a half day).
 * A worked weekly off is already paid, so it earns no extra money. Instead it is kept as a credit
 * and used up, in the same month or any later month, against days that would otherwise be lost:
 * absences, half-days cut for lateness and weekly offs lost to the sandwich rule. Arrears never
 * expire and carry across financial years. Counting starts from ARREARS_START, the month HR began
 * keeping the arrears sheet.
 *
 * The ledger is computed from the attendance register month by month, plus any credits HR has
 * entered by hand (work that is not on the register). Nothing is stored, so it always agrees with
 * the attendance the payslip is built from.
 */

export interface ArrearsMonth {
    year: number;
    month: number;
    opening: number;
    /** Weekly-off days worked this month (from the register) plus manual credits. */
    earned: number;
    manualCredit: number;
    /** Days that would have been lost this month: absences, cut half days, weekly offs lost. */
    absences: number;
    /** Arrears used up against those days this month. */
    adjusted: number;
    /** Left at the end of the month, still available for the rest of the financial year. */
    closing: number;
    /** Approved leave days in the month (from the register). */
    leaveDays: number;
    /** Unpaid leave in the month: loss of pay that arrears and earned leave never cover. */
    unpaidDays?: number;
}

export interface ArrearsPosition {
    empNo: string;
    fyLabel: string;
    months: ArrearsMonth[];
    /** The requested month's row. */
    current: ArrearsMonth;
}

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const r2 = (n: number) => Math.round(n * 100) / 100;

/** The first month arrears are counted from (June 2026, where the HR arrears sheet begins). */
export const ARREARS_START = { year: 2026, month: 6 };

export function financialYearStart(year: number, month: number): number {
    return month >= 4 ? year : year - 1;
}

export function fyLabel(fyStart: number): string {
    return `${fyStart}-${String((fyStart + 1) % 100).padStart(2, "0")}`;
}

/** Pure arithmetic for one person's financial year, so it can be tested without a database. */
export function runArrearsYear(
    months: { year: number; month: number; earned: number; manualCredit?: number; absences: number; leaveDays?: number; unpaidDays?: number; used?: number }[],
): ArrearsMonth[] {
    const out: ArrearsMonth[] = [];
    let balance = 0;
    for (const m of months) {
        const manual = m.manualCredit ?? 0;
        const earned = r2(m.earned + manual);
        const available = balance + earned;
        // A tallied month uses exactly the arrear days the sheet used, even if fewer had been recorded as earned.
        const adjusted = m.used ?? r2(Math.min(Math.max(0, m.absences), available));
        const closing = r2(Math.max(0, available - adjusted));
        out.push({
            year: m.year, month: m.month, opening: r2(balance), earned, manualCredit: manual,
            absences: r2(m.absences), adjusted, closing, leaveDays: m.leaveDays ?? 0, unpaidDays: m.unpaidDays ?? 0,
        });
        balance = closing;
    }
    return out;
}

const CACHE_MS = 60 * 1000;
const cache = new Map<string, { at: number; result: Map<string, ArrearsPosition> }>();

export function clearArrearsCache() {
    cache.clear();
}

export async function arrearsLedger(
    empnos: string[],
    year: number,
    month: number,
    today: Date = new Date(),
): Promise<Map<string, ArrearsPosition>> {
    const key = `${year}-${month}-${[...empnos].sort().join(",")}`;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.result;

    const arrearsOn = (await PolicyConfigService.get<boolean>("payroll.arrears.enabled")) !== false;
    // People who do not keep weekly-off work as arrear days (their hours are paid as overtime instead).
    const noArrears = new Set(String((await PolicyConfigService.get<string>("payroll.arrears.excluded_people")) ?? "").split(/[,\s]+/).map((s) => s.trim().toUpperCase()).filter(Boolean));
    const periods: { y: number; m: number }[] = [];
    for (let y = ARREARS_START.year, m = ARREARS_START.month; y < year || (y === year && m <= month); m++) {
        if (m === 13) { m = 1; y++; }
        if (y > year || (y === year && m > month)) break;
        periods.push({ y, m });
    }

    const credits = await prisma.arrearCredit.findMany({
        where: {
            employeeId: { in: empnos },
            workDate: { gte: new Date(ARREARS_START.year, ARREARS_START.month - 1, 1) },
        },
        select: { employeeId: true, workDate: true, days: true },
    });

    const perEmp = new Map<string, { year: number; month: number; earned: number; manualCredit: number; absences: number; leaveDays: number; unpaidDays: number; used?: number }[]>();
    const tallied = await reconciledMonths();
    for (const p of periods) {
        const reg = await buildMonthlyRegister({ year: p.y, month: p.m, empnos, today });
        for (const row of reg.rows) {
            const manual = credits
                .filter((c) => c.employeeId === row.empNo && c.workDate.getFullYear() === p.y && c.workDate.getMonth() + 1 === p.m)
                .reduce((a, c) => a + c.days, 0);
            const list = perEmp.get(row.empNo) ?? [];
            list.push({
                year: p.y, month: p.m,
                earned: arrearsOn && !noArrears.has(row.empNo.toUpperCase()) ? row.totals.arrearsEarned : 0,
                manualCredit: arrearsOn && !noArrears.has(row.empNo.toUpperCase()) ? manual : 0,
                absences: row.totals.ab + row.totals.offLoss - row.totals.unpaid,
                unpaidDays: row.totals.unpaid,
                leaveDays: row.totals.lv,
                used: tallied[monthKey(p.y, p.m)]?.[row.empNo]?.arrears,
            });
            perEmp.set(row.empNo, list);
        }
    }

    const result = new Map<string, ArrearsPosition>();
    for (const [empNo, list] of perEmp) {
        const months = runArrearsYear(list);
        const current = months.find((m) => m.year === year && m.month === month);
        if (current) result.set(empNo, { empNo, fyLabel: `from ${MONTH_NAMES[ARREARS_START.month - 1]} ${ARREARS_START.year}`, months, current });
    }
    cache.set(key, { at: Date.now(), result });
    return result;
}

/**
 * The register as downloaded: company staff get the arrears used this month in the "Arrears Days" column, counted
 * into the days payable, and the month's arrears earned and left. Contract workers earn no arrears.
 */
export async function withArrears(reg: MonthlyRegister) {
    const empnos = reg.rows.filter((r) => !r.contract).map((r) => r.empNo);
    const ledger = empnos.length ? await arrearsLedger(empnos, reg.year, reg.month) : new Map<string, ArrearsPosition>();
    // Same ledger the payslip uses, so the sheet and the payslip agree on days made good from leave.
    const { payrollLedger } = await import("./payrollLedger.service");
    const payroll = empnos.length ? await payrollLedger(empnos, reg.year, reg.month).catch(() => null) : null;
    return {
        ...reg,
        rows: reg.rows.map((r) => {
            const a = ledger.get(r.empNo)?.current;
            if (!a) return { ...r, arrears: undefined, leaveLedger: undefined };
            const lv = payroll?.get(r.empNo)?.leave;
            const leaveAdjusted = lv?.adjusted ?? 0;
            return {
                ...r,
                arrears: a,
                leaveLedger: lv,
                totals: { ...r.totals, arrears: a.adjusted, leaveAdjusted, td: Math.round((r.totals.td + a.adjusted + leaveAdjusted) * 100) / 100 },
            };
        }),
    };
}
