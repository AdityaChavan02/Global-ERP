import prisma from "../prisma/client";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";

/**
 * Targeted payslip refresh. A change to one person's attendance, leave, arrears or advance marks only that person and
 * that month as dirty; a short while later (so a burst of punches is one job, not one per punch) only those saved
 * payslips are recalculated. A change in an earlier month also marks the later months that already have a payslip,
 * because arrears and leave balances carry forward. Nothing else is touched, and nothing is emailed.
 */

const DEBOUNCE_MS = 10_000;
const MAX_WAIT_MS = 60_000;

const dirty = new Map<string, Set<string>>(); // "year-month" -> employee numbers
let timer: NodeJS.Timeout | null = null;
let firstMarkedAt = 0;
let running = false;

const monthKey = (year: number, month: number) => `${year}-${String(month).padStart(2, "0")}`;

/** Marks these people's payslips for the month containing `when` (and the months after it) as needing a refresh. */
export function markPayrollDirty(empNos: string[], when: Date | { month: number; year: number } = new Date()): void {
    const year = when instanceof Date ? when.getFullYear() : when.year;
    const month = when instanceof Date ? when.getMonth() + 1 : when.month;
    if (!empNos.length) return;
    const k = monthKey(year, month);
    const set = dirty.get(k) ?? new Set<string>();
    for (const e of empNos) set.add(e);
    dirty.set(k, set);
    schedule();
}

function schedule() {
    const now = Date.now();
    if (!firstMarkedAt) firstMarkedAt = now;
    if (timer) clearTimeout(timer);
    const wait = Math.max(0, Math.min(DEBOUNCE_MS, MAX_WAIT_MS - (now - firstMarkedAt)));
    timer = setTimeout(() => { void flushPayrollRefresh(); }, wait);
    timer.unref?.();
}

/** Refreshes everything marked so far. Safe to call at any time; overlapping calls wait for the running one. */
export async function flushPayrollRefresh(): Promise<{ payslips: number; months: number }> {
    if (running) { schedule(); return { payslips: 0, months: 0 }; }
    running = true;
    if (timer) { clearTimeout(timer); timer = null; }
    firstMarkedAt = 0;
    const batch = new Map(dirty);
    dirty.clear();
    let payslips = 0;
    try {
        // Walk the months in order. A person is refreshed in a month they were marked for, and in the next month only if
        // the balances carried out of the month before (arrears, casual leave) actually changed. Otherwise later payslips
        // are left exactly as they were.
        const { loadPayPeriod, refreshStoredPayslip } = await import("./payslipRefresh.service");
        const { syncLeaveBalancesFromLedger } = await import("./payrollLedger.service");
        const rows = await prisma.policyConfig.findMany({ where: { organizationId: DEFAULT_ORG_ID }, select: { key: true, value: true } });
        const marked = [...batch.entries()].map(([k, emps]) => { const [y, m] = k.split("-").map(Number); return { y, m, emps }; });
        if (!marked.length) return { payslips: 0, months: 0 };
        const idx = (y: number, m: number) => y * 12 + m;
        const first = Math.min(...marked.map((x) => idx(x.y, x.m)));
        const now = new Date();
        const last = idx(now.getFullYear(), now.getMonth() + 1);
        const everyone = new Set<string>();
        let carry = new Set<string>();
        let monthsDone = 0;
        for (let i = first; i <= last; i++) {
            const y = Math.floor((i - 1) / 12), m = ((i - 1) % 12) + 1;
            const emps = new Set<string>(carry);
            for (const x of marked) if (idx(x.y, x.m) === i) for (const e of x.emps) emps.add(e);
            carry = new Set<string>();
            if (!emps.size) continue;
            const list = [...emps];
            const stored = await prisma.payslip.findMany({ where: { empNo: { in: list }, payMonth: m, payYear: y } });
            if (!stored.length) continue; // no saved payslip that month: nothing to refresh, and nothing carries on from it
            const period = await loadPayPeriod(m, y, stored.map((s) => s.empNo));
            if (!period) continue;
            monthsDone++;
            for (const s of stored) {
                everyone.add(s.empNo);
                const ok = await refreshStoredPayslip(s.empNo, m, y, period, rows).catch(() => false);
                if (!ok) continue;
                payslips++;
                const after = await prisma.payslip.findUnique({ where: { id: s.id }, select: { arrearBalance: true, clBalance: true } });
                if (after && (after.arrearBalance !== s.arrearBalance || after.clBalance !== s.clBalance)) carry.add(s.empNo);
            }
        }
        if (everyone.size) await syncLeaveBalancesFromLedger(new Date(), true, [...everyone]).catch((e) => console.error("[payroll-refresh] leave balance sync failed:", e));
        return { payslips, months: monthsDone };
    } catch (e) {
        console.error("[payroll-refresh] failed:", e);
        return { payslips, months: 0 };
    } finally {
        running = false;
        if (dirty.size) schedule();
    }
}

/** Marks every person on payroll for one month (used when a rule that applies to everyone changes). */
export async function markAllPayrollDirty(month: number, year: number): Promise<number> {
    const rows = await prisma.payslip.findMany({ where: { payMonth: month, payYear: year }, select: { empNo: true } });
    markPayrollDirty(rows.map((r) => r.empNo), { month, year });
    return rows.length;
}
