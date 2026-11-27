import { LeaveType, EmploymentType } from "@prisma/client";
import prisma from "../prisma/client";
import { PolicyConfigService } from "./policyConfig.service";
import { monthlyCreditCl } from "../utils/leaveEligibility";

/**
 * Leave accrual mechanics (HRMS spec 5.7 + 5.7.5). Accrual is a stored,
 * queryable number computed by a scheduled job - never derived ad hoc on
 * page load - so balance lookups are cheap and "why is my balance X" is
 * always answerable from LeaveAccrualLog.
 *
 * Confirmed policy (Section 2 of the plan, answered 2026-08-20): during
 * probation an employee accrues 1.5 unpaid days/month into a combined
 * CL/SL-equivalent pool (modeled here as LeaveType.PROBATION), no EL
 * access. On confirmation (the day after probationEndDate), the profile
 * switches to standard accrual (0.5 CL + 0.5 SL + 1.5 EL = 2.5/month),
 * non-retroactively - days already accrued as PROBATION stay as PROBATION.
 */

const round2 = (n: number) => Math.round(n * 100) / 100;

/** The day earned leave starts: one year after joining, and not before the probation has ended. */
export function earnedLeaveStart(dateOfJoining: Date, employmentType: EmploymentType, probationEndDate: Date | null): Date {
    const start = new Date(dateOfJoining.getFullYear() + 1, dateOfJoining.getMonth(), dateOfJoining.getDate());
    if (employmentType === EmploymentType.PROBATION && probationEndDate) {
        const confirmed = new Date(probationEndDate.getFullYear(), probationEndDate.getMonth(), probationEndDate.getDate() + 1);
        if (confirmed > start) return confirmed;
    }
    return start;
}

function daysInMonth(year: number, monthIndex0: number): number {
    return new Date(year, monthIndex0 + 1, 0).getDate();
}

/**
 * Fraction of a calendar month's accrual an employee earns, pro-rated by
 * calendar days from their date of joining if they joined during that
 * month, else 1 (full month).
 */
function accrualFractionForMonth(dateOfJoining: Date, year: number, monthIndex0: number): number {
    const totalDays = daysInMonth(year, monthIndex0);
    const joinedThisMonth = dateOfJoining.getFullYear() === year && dateOfJoining.getMonth() === monthIndex0;
    if (!joinedThisMonth) return 1;
    const dayOfMonth = dateOfJoining.getDate();
    const daysWorked = totalDays - dayOfMonth + 1;
    return round2(daysWorked / totalDays);
}

async function creditBalance(
    employeeId: string,
    leaveType: LeaveType,
    amount: number,
    reason: string
) {
    if (amount <= 0) return;
    const result = await prisma.$transaction(async (tx) => {
        const balance = await tx.leaveBalance.upsert({
            where: { employeeId_leaveType: { employeeId, leaveType } },
            create: { employeeId, leaveType, accrued: amount },
            update: { accrued: { increment: amount } },
        });
        return balance;
    });
    await prisma.leaveAccrualLog.create({
        data: { employeeId, leaveType, amount, reason, balanceAfter: result.accrued },
    });
}

/**
 * Runs one employee's accrual for a given (year, monthIndex0) if it hasn't
 * already run for that month (idempotent via a dedupe check against
 * LeaveAccrualLog's reason string, so a scheduler retry never double-credits).
 */
export async function accrueMonthlyForEmployee(
    employee: { EMPNO: string; dateOfJoining: Date | null; employmentType: EmploymentType; probationEndDate: Date | null; status: string },
    year: number,
    monthIndex0: number
): Promise<void> {
    if (employee.status !== "ACTIVE" || !employee.dateOfJoining) return;
    if (employee.dateOfJoining > new Date(year, monthIndex0 + 1, 0)) return; // hasn't joined yet as of this month

    const monthKey = `${year}-${String(monthIndex0 + 1).padStart(2, "0")}`;
    // A probation rate of 0 means "no separate probation pool": probationers
    // then earn the standard monthly casual leave like everyone else.
    const probationRate = await PolicyConfigService.get<number>("leave.probation.monthly_accrual_days");
    const isProbationThisMonth =
        probationRate > 0 &&
        employee.employmentType === EmploymentType.PROBATION &&
        (!employee.probationEndDate || employee.probationEndDate >= new Date(year, monthIndex0, 1));

    const fraction = accrualFractionForMonth(employee.dateOfJoining, year, monthIndex0);
    if (fraction <= 0) return;

    if (isProbationThisMonth) {
        const already = await prisma.leaveAccrualLog.findFirst({
            where: { employeeId: employee.EMPNO, leaveType: LeaveType.PROBATION, reason: `monthly_accrual:${monthKey}` },
        });
        if (already) return;

        await creditBalance(employee.EMPNO, LeaveType.PROBATION, round2(probationRate * fraction), `monthly_accrual:${monthKey}`);
        return;
    }

    const [alreadyCl, alreadySl, alreadyEl] = await Promise.all([
        prisma.leaveAccrualLog.findFirst({ where: { employeeId: employee.EMPNO, leaveType: LeaveType.CL, reason: `monthly_accrual:${monthKey}` } }),
        prisma.leaveAccrualLog.findFirst({ where: { employeeId: employee.EMPNO, leaveType: LeaveType.SL, reason: `monthly_accrual:${monthKey}` } }),
        prisma.leaveAccrualLog.findFirst({ where: { employeeId: employee.EMPNO, leaveType: LeaveType.EL, reason: `monthly_accrual:${monthKey}` } }),
    ]);

    const [slRate, elRate] = await Promise.all([
        PolicyConfigService.get<number>("leave.sl.monthly_accrual"),
        PolicyConfigService.get<number>("leave.el.monthly_accrual"),
    ]);

    const [clOn, slOn, elOn] = await Promise.all([
        PolicyConfigService.get<boolean>("leave.cl.enabled"),
        PolicyConfigService.get<boolean>("leave.sl.enabled"),
        PolicyConfigService.get<boolean>("leave.el.enabled"),
    ]);
    if (!alreadyCl && clOn !== false) {
        // Casual leave starts after one year of employment, then accrues monthly. No balance cap.
        // Earned leave starts only after one full year with the company AND once the person is confirmed on the company
        // payroll (after probation, if they were on probation). Nothing is credited for the months before that.
        const joined = earnedLeaveStart(employee.dateOfJoining, employee.employmentType, employee.probationEndDate);
        const clRate = (await PolicyConfigService.get<number>("leave.cl.monthly_accrual")) ?? 1; // days credited per eligible month (Policy Configuration)
        const clCredit = joined
            ? round2(monthlyCreditCl({ y: joined.getFullYear(), m: joined.getMonth() + 1, d: joined.getDate() }, year, monthIndex0 + 1) * (Number.isFinite(clRate) ? clRate : 1))
            : 0;
        await creditBalance(employee.EMPNO, LeaveType.CL, clCredit, `monthly_accrual:${monthKey}`);
    }
    if (!alreadySl && slOn !== false) await creditBalance(employee.EMPNO, LeaveType.SL, round2(slRate * fraction), `monthly_accrual:${monthKey}`);
    if (!alreadyEl && elOn !== false) await creditBalance(employee.EMPNO, LeaveType.EL, round2(elRate * fraction), `monthly_accrual:${monthKey}`);

    // Female PMS Leave: 1/month mandatory, gender-gated, tracked as its own
    // type per spec 5.7.3 rather than folded into CL/SL.
    const fullEmployee = await prisma.employee.findUnique({ where: { EMPNO: employee.EMPNO }, select: { gender: true } });
    if (fullEmployee?.gender === "FEMALE") {
        const alreadyPms = await prisma.leaveAccrualLog.findFirst({ where: { employeeId: employee.EMPNO, leaveType: LeaveType.PMS, reason: `monthly_accrual:${monthKey}` } });
        if (!alreadyPms) {
            const pmsRate = await PolicyConfigService.get<number>("leave.pms.monthly_days");
            const carryForward = await PolicyConfigService.get<boolean>("leave.pms.carry_forward");
            if (!carryForward) {
                // Use-it-or-lose-it: reset any unused PMS balance to 0 before
                // crediting this month's grant, so it never silently pools up.
                await prisma.leaveBalance.upsert({
                    where: { employeeId_leaveType: { employeeId: employee.EMPNO, leaveType: LeaveType.PMS } },
                    create: { employeeId: employee.EMPNO, leaveType: LeaveType.PMS, accrued: 0 },
                    update: { accrued: 0, used: 0 },
                });
            }
            await creditBalance(employee.EMPNO, LeaveType.PMS, pmsRate, `monthly_accrual:${monthKey}`);
        }
    }
}

/** Runs monthly accrual for every active employee for the current
 * (year, month). Called by the scheduled job; also directly callable from
 * tests/backfills with an explicit period. */
export async function runMonthlyAccrualForAllEmployees(year: number, monthIndex0: number): Promise<{ processed: number }> {
    const employees = await prisma.employee.findMany({
        where: { status: "ACTIVE" },
        select: { EMPNO: true, dateOfJoining: true, employmentType: true, probationEndDate: true, status: true },
    });
    for (const emp of employees) {
        await accrueMonthlyForEmployee(emp, year, monthIndex0);
    }
    return { processed: employees.length };
}

/**
 * Credits every month from the later of the joining month and January of
 * `now`'s year up to `now`'s month, skipping months already credited. Cheap in
 * steady state (one lookup per employee) and self-healing: if the server was
 * down on the 1st, or the policy was just switched on, the next run fills the gap.
 */
export async function catchUpAccrualForEmployee(
    employee: { EMPNO: string; dateOfJoining: Date | null; employmentType: EmploymentType; probationEndDate: Date | null; status: string },
    now: Date = new Date()
): Promise<void> {
    if (employee.status !== "ACTIVE" || !employee.dateOfJoining) return;
    // Only completed months are credited: the current month is credited when it ends.
    const lastCompleted = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastKey = `monthly_accrual:${lastCompleted.getFullYear()}-${String(lastCompleted.getMonth() + 1).padStart(2, "0")}`;
    const done = await prisma.leaveAccrualLog.findFirst({
        where: { employeeId: employee.EMPNO, leaveType: LeaveType.CL, reason: lastKey },
        select: { id: true },
    });
    if (done) return;

    const joined = employee.dateOfJoining;
    const fromYear = Math.max(joined.getFullYear(), lastCompleted.getFullYear());
    const fromMonth = fromYear === joined.getFullYear() ? joined.getMonth() : 0;
    for (let y = fromYear; y <= lastCompleted.getFullYear(); y++) {
        const firstMonth = y === fromYear ? fromMonth : 0;
        const lastMonth = y === lastCompleted.getFullYear() ? lastCompleted.getMonth() : 11;
        for (let m = firstMonth; m <= lastMonth; m++) {
            await accrueMonthlyForEmployee(employee, y, m);
        }
    }
}

export async function runCatchUpAccrualForAllEmployees(now: Date = new Date()): Promise<{ processed: number }> {
    const employees = await prisma.employee.findMany({
        where: { status: "ACTIVE", deletedAt: null },
        select: { EMPNO: true, dateOfJoining: true, employmentType: true, probationEndDate: true, status: true },
    });
    for (const emp of employees) {
        await catchUpAccrualForEmployee(emp, now);
    }
    return { processed: employees.length };
}
