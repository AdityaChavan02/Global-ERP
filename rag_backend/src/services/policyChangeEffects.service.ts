import prisma from "../prisma/client";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";

/**
 * What a saved setting touches, and only that. When Policy Configuration is saved, the person says from which date the change
 * applies, and the settings that changed decide what is recalculated from that month to this one:
 *   attendance rules (lates, short leave, shift, sandwich...)  -> the penalties of those months, then the payslips
 *   pay and statutory settings (payroll.*, ctc.*, statutory.*) -> the payslips of those months
 *   leave settings that change balances (arrears, leave adjustment) -> the payslips of those months
 * A confirmed month is closed and stays as it is unless finance asks for it. Everything else (names, switches nobody
 * calculates from, reminders) triggers nothing. Each recalculation touches saved payslips only, never sends mail.
 */

const ATTENDANCE_RULE = /^attendance\.(late|short_|shift|class\.|rules|missing_punch|sandwich|half_day_leave_late_cut|birthday_paid_leave)/;
const PAY_RULE = /^(payroll\.(pf|pt|overtime|arrears|leave_adjustment|double_shift)|ctc\.|statutory\.)/;

export function classifyPolicyChange(keys: string[]): { attendance: boolean; pay: boolean } {
    const attendance = keys.some((k) => ATTENDANCE_RULE.test(k));
    const pay = attendance || keys.some((k) => PAY_RULE.test(k));
    return { attendance, pay };
}

export type Effective = { from: Date; month: number; year: number };
export type EffectsPlan = { months: { month: number; year: number }[]; skipped: { month: number; year: number }[] };

/** "2026-11-15" (or "2026-11") from the person saving: the day the new setting starts to count. Returns the date, or a message. */
export function parseEffectiveFrom(v: unknown, now: Date = new Date()): Effective | string {
    const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(String(v ?? "").trim());
    if (!m) return "Choose the date from which this change applies.";
    const year = Number(m[1]), month = Number(m[2]), day = Number(m[3] ?? 1);
    const from = new Date(year, month - 1, day);
    if (month < 1 || month > 12 || from.getMonth() !== month - 1) return "That date is not valid.";
    if (from.getTime() > now.getTime()) return "The date cannot be in the future.";
    if (from.getTime() < new Date(now.getFullYear(), now.getMonth() - 18, 1).getTime()) return "That date is too far back. Choose a date within the last 18 months.";
    return { from, month, year };
}

/**
 * The months a change recalculates: the month of the chosen date up to this month. A month finance has confirmed is closed
 * and is left out (and reported back as skipped) unless the person saving asked for it and holds payroll edit.
 */
export async function planPolicyEffects(eff: Effective, includeConfirmed: boolean, now: Date = new Date()): Promise<EffectsPlan> {
    const all: { month: number; year: number }[] = [];
    for (let y = eff.year, m = eff.month; y < now.getFullYear() || (y === now.getFullYear() && m <= now.getMonth() + 1); m === 12 ? (y++, m = 1) : m++) all.push({ month: m, year: y });
    const confirmed = await prisma.payrollConfirmation.findMany({ where: { organizationId: DEFAULT_ORG_ID, OR: all.map((x) => ({ payMonth: x.month, payYear: x.year })) }, select: { payMonth: true, payYear: true } });
    const closed = new Set(confirmed.map((c) => `${c.payYear}-${c.payMonth}`));
    const isClosed = (x: { month: number; year: number }) => closed.has(`${x.year}-${x.month}`);
    return { months: includeConfirmed ? all : all.filter((x) => !isClosed(x)), skipped: includeConfirmed ? [] : all.filter(isClosed) };
}

export async function applyPolicyChangeEffects(keys: string[], plan: EffectsPlan, eff: Effective): Promise<{ months: number; penaltiesChanged: number }> {
    const what = classifyPolicyChange(keys);
    if (!what.pay || !plan.months.length) return { months: 0, penaltiesChanged: 0 };
    let penaltiesChanged = 0;
    if (what.attendance) {
        const { recomputePenalties } = await import("./attendancePenalty.service");
        const emps = await prisma.employee.findMany({ where: { status: "ACTIVE", deletedAt: null }, select: { EMPNO: true } });
        const ids = emps.map((e) => e.EMPNO);
        const now = new Date();
        const reread = keys.some((k) => /full_day_(min_time|shortfall_minutes)$|^biometric./.test(k));
        // One month at a time, so a confirmed month in between is never touched. The first month starts at the chosen day.
        for (const m of plan.months) {
            const monthStart = new Date(m.year, m.month - 1, 1);
            const from = eff.from.getTime() > monthStart.getTime() ? eff.from : monthStart;
            const to = new Date(Math.min(new Date(m.year, m.month, 1).getTime() - 1, now.getTime()));
            // A changed full-day minimum changes the short-hours mark itself, which is set when each day is read: read the
            // days again first, then work the penalties out.
            if (reread) {
                const { foldEmployeeDay } = await import("./biometricAttendance.service");
                const days = await prisma.attendanceRecord.findMany({ where: { employeeId: { in: ids }, date: { gte: from, lte: to } }, select: { employeeId: true, date: true }, orderBy: { date: "asc" } });
                for (const d of days) await foldEmployeeDay(d.employeeId, d.date).catch(() => undefined);
            }
            penaltiesChanged += (await recomputePenalties(ids, { from, to })).changed;
        }
    }
    const { clearArrearsCache } = await import("./arrears.service");
    clearArrearsCache();
    const { markAllPayrollDirty } = await import("./payrollRefreshQueue");
    for (const m of plan.months) await markAllPayrollDirty(m.month, m.year);
    return { months: plan.months.length, penaltiesChanged };
}
