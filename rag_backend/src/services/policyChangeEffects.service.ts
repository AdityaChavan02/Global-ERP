import prisma from "../prisma/client";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";

/**
 * What a saved setting touches, and only that. When Policy Configuration is saved, the settings that changed decide what
 * is recalculated:
 *   attendance rules (lates, short leave, shift, sandwich...)  -> the penalties of the open months, then the payslips
 *   pay and statutory settings (payroll.*, ctc.*, statutory.*) -> the payslips of the open months
 *   leave settings that change balances (arrears, leave adjustment) -> the payslips of the open months
 * "Open" means the current month and the one before it, and only when finance has not confirmed that month: a confirmed
 * month is closed and never moves on its own. Everything else (names, switches nobody calculates from, reminders) triggers
 * nothing. Each recalculation touches saved payslips only, never sends mail.
 */

const ATTENDANCE_RULE = /^attendance\.(late|short_|shift|class\.|rules|missing_punch|sandwich|half_day_leave_late_cut|birthday_paid_leave)/;
const PAY_RULE = /^(payroll\.(pf|pt|overtime|arrears|leave_adjustment|double_shift)|ctc\.|statutory\.)/;

export function classifyPolicyChange(keys: string[]): { attendance: boolean; pay: boolean } {
    const attendance = keys.some((k) => ATTENDANCE_RULE.test(k));
    const pay = attendance || keys.some((k) => PAY_RULE.test(k));
    return { attendance, pay };
}

async function openMonths(now: Date = new Date()): Promise<{ month: number; year: number }[]> {
    const cur = { month: now.getMonth() + 1, year: now.getFullYear() };
    const prev = now.getMonth() === 0 ? { month: 12, year: now.getFullYear() - 1 } : { month: now.getMonth(), year: now.getFullYear() };
    const confirmed = await prisma.payrollConfirmation.findMany({ where: { organizationId: DEFAULT_ORG_ID, OR: [cur, prev].map((m) => ({ payMonth: m.month, payYear: m.year })) }, select: { payMonth: true, payYear: true } });
    const closed = new Set(confirmed.map((c) => `${c.payYear}-${c.payMonth}`));
    return [prev, cur].filter((m) => !closed.has(`${m.year}-${m.month}`));
}

export async function applyPolicyChangeEffects(keys: string[]): Promise<{ months: number; penaltiesChanged: number }> {
    const what = classifyPolicyChange(keys);
    if (!what.pay) return { months: 0, penaltiesChanged: 0 };
    const months = await openMonths();
    if (!months.length) return { months: 0, penaltiesChanged: 0 };
    let penaltiesChanged = 0;
    if (what.attendance) {
        const { recomputePenalties } = await import("./attendancePenalty.service");
        const emps = await prisma.employee.findMany({ where: { status: "ACTIVE", deletedAt: null }, select: { EMPNO: true } });
        const first = months[0];
        const from = new Date(first.year, first.month - 1, 1);
        const to = new Date();
        // A changed full-day minimum changes the short-hours mark itself, which is set when each day is read: read the open
        // months' days again first, then work the penalties out.
        if (keys.some((k) => /full_day_(min_time|shortfall_minutes)$|^biometric./.test(k))) {
            const { foldEmployeeDay } = await import("./biometricAttendance.service");
            const days = await prisma.attendanceRecord.findMany({ where: { employeeId: { in: emps.map((e) => e.EMPNO) }, date: { gte: from } }, select: { employeeId: true, date: true }, orderBy: { date: "asc" } });
            for (const d of days) await foldEmployeeDay(d.employeeId, d.date).catch(() => undefined);
        }
        penaltiesChanged = (await recomputePenalties(emps.map((e) => e.EMPNO), { from, to })).changed;
    }
    const { clearArrearsCache } = await import("./arrears.service");
    clearArrearsCache();
    const { markAllPayrollDirty } = await import("./payrollRefreshQueue");
    for (const m of months) await markAllPayrollDirty(m.month, m.year);
    return { months: months.length, penaltiesChanged };
}
