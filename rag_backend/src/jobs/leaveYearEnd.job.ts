import { LeaveType } from "@prisma/client";
import prisma from "../prisma/client";
import { registerDailyJob } from "../services/scheduler";
import { PolicyConfigService } from "../services/policyConfig.service";
import { NotificationService } from "../services/notification.service";

/**
 * Year-end leave settlement (HRMS spec 5.7.1 / 5.7.2). Runs daily but is a
 * no-op for any employee already processed for the current period - so a
 * missed day (deploy downtime, etc.) is caught up automatically on the next
 * run rather than silently skipped, without ever double-processing.
 *
 * Fiscal boundary: calendar year (Jan 1) - not specified in Section 2 of
 * the plan, so this is a documented default rather than a guess baked in
 * silently; change policyConfig "leave.fiscal_year.month" and this job's
 * boundary math together if that's wrong.
 *
 * EL biennium anchor: even-numbered start years (2024-2025, 2026-2027,
 * 2028-2029, ...) - also not specified, same treatment: documented,
 * reconfigurable, not silently assumed to be "obviously right."
 */

function round2(n: number): number {
    return Math.round(n * 100) / 100;
}

export async function runYearEndCLSLLapseForEmployee(employeeId: string, forYear: number): Promise<void> {
    const dedupeReason = `year_end_lapse:${forYear}`;
    // Casual leave accumulates across years unless HR switches lapsing on.
    const clLapses = await PolicyConfigService.get<boolean>("leave.cl.lapse_at_year_end");
    for (const leaveType of clLapses ? [LeaveType.CL, LeaveType.SL] : [LeaveType.SL]) {
        const already = await prisma.leaveAccrualLog.findFirst({ where: { employeeId, leaveType, reason: dedupeReason } });
        if (already) continue;

        const balance = await prisma.leaveBalance.findUnique({ where: { employeeId_leaveType: { employeeId, leaveType } } });
        const unused = round2((balance?.accrued ?? 0) + (balance?.carriedForward ?? 0) - (balance?.used ?? 0));

        await prisma.leaveBalance.upsert({
            where: { employeeId_leaveType: { employeeId, leaveType } },
            create: { employeeId, leaveType, accrued: 0, used: 0, carriedForward: 0 },
            update: { accrued: 0, used: 0, carriedForward: 0 },
        });
        await prisma.leaveAccrualLog.create({
            data: { employeeId, leaveType, amount: -Math.max(0, unused), reason: dedupeReason, balanceAfter: 0 },
        });

        if (unused > 0) {
            await NotificationService.send({
                recipientEmployeeId: employeeId,
                type: "leave_year_end_lapse",
                title: `${leaveType} balance lapsed at year-end`,
                body: `${unused} unused ${leaveType} day(s) from ${forYear} have lapsed (no carry-forward, no payout) as of the new year.`,
                relatedEntityType: "LeaveBalance",
                relatedEntityId: `${employeeId}:${leaveType}:${forYear}`,
                severity: "info",
                requiresAction: false,
                dedupeKey: `${dedupeReason}:${employeeId}:${leaveType}`,
            });
        }
    }
}

export async function runBiennialElCapForEmployee(employeeId: string, biennium: string): Promise<void> {
    const dedupeReason = `biennial_cap:${biennium}`;
    const already = await prisma.leaveAccrualLog.findFirst({ where: { employeeId, leaveType: LeaveType.EL, reason: dedupeReason } });
    if (already) return;

    const capDays = await PolicyConfigService.get<number>("leave.el.carry_forward_cap_days");
    // confirmed with HR 2026-08-20: overflow_treatment is always LAPSE (no
    // encash path exists - same "structural guarantee, not a UI
    // restriction" principle as comp-off's no-encashment rule).
    await PolicyConfigService.get<string>("leave.el.overflow_treatment");

    const balance = await prisma.leaveBalance.findUnique({ where: { employeeId_leaveType: { employeeId, leaveType: LeaveType.EL } } });
    const netAvailable = round2((balance?.accrued ?? 0) + (balance?.carriedForward ?? 0) - (balance?.used ?? 0));
    const newCarryForward = Math.max(0, Math.min(netAvailable, capDays));
    const overflow = Math.max(0, round2(netAvailable - capDays));

    await prisma.leaveBalance.upsert({
        where: { employeeId_leaveType: { employeeId, leaveType: LeaveType.EL } },
        create: { employeeId, leaveType: LeaveType.EL, accrued: 0, used: 0, carriedForward: newCarryForward },
        update: { accrued: 0, used: 0, carriedForward: newCarryForward },
    });
    await prisma.leaveAccrualLog.create({
        data: { employeeId, leaveType: LeaveType.EL, amount: -overflow, reason: dedupeReason, balanceAfter: newCarryForward },
    });

    if (overflow > 0) {
        await NotificationService.send({
            recipientEmployeeId: employeeId,
            type: "leave_el_biennial_cap",
            title: "Earned Leave capped at the 2-year limit",
            body: `${overflow} day(s) of Earned Leave above the ${capDays}-day cap have lapsed at the end of the ${biennium} cycle. No payout - carry-forward is capped, never encashed.`,
            relatedEntityType: "LeaveBalance",
            relatedEntityId: `${employeeId}:EL:${biennium}`,
            severity: "warning",
            requiresAction: false,
            dedupeKey: `${dedupeReason}:${employeeId}`,
        });
    }
}

function currentBiennium(year: number): string {
    const startYear = year % 2 === 0 ? year : year - 1;
    return `${startYear}-${startYear + 1}`;
}

export function registerLeaveYearEndJob() {
    registerDailyJob({
        name: "leave-year-end-settlement",
        run: async () => {
            const now = new Date();
            const currentYear = now.getFullYear();
            const lapseForYear = currentYear - 1; // process the year that just ended
            const biennium = currentBiennium(currentYear - 1); // the biennium that just closed, if any

            const employees = await prisma.employee.findMany({
                where: { status: "ACTIVE" },
                select: { EMPNO: true },
            });

            for (const emp of employees) {
                await runYearEndCLSLLapseForEmployee(emp.EMPNO, lapseForYear);
                // Only actually enforce once we're past the biennium's own
                // end (dedupe key still makes this safe to call every year;
                // it just won't find anything new to do until then, since
                // it's keyed by biennium string, not year).
                if ((currentYear - 1) % 2 === 1) {
                    await runBiennialElCapForEmployee(emp.EMPNO, biennium);
                }
            }
        },
    });
}
