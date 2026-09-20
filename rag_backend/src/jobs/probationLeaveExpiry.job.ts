import { LeaveType, EmploymentType } from "@prisma/client";
import prisma from "../prisma/client";
import { registerDailyJob } from "../services/scheduler";
import { PolicyConfigService } from "../services/policyConfig.service";
import { AuditService } from "../services/audit.service";
import { NotificationService } from "../services/notification.service";

function addMonths(date: Date, months: number): Date {
    const d = new Date(date);
    d.setMonth(d.getMonth() + months);
    return d;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * F3.3 (confirmed with user 2026-09-05): probation is 2 months long, and
 * any unused PROBATION-accrued leave expires the day after the probation
 * period ends - it does not carry forward into the employee's standard
 * CL/SL/EL balances on confirmation. The probation *end date* is
 * `Employee.probationEndDate` when HR has set one, else date of joining
 * plus the configured duration (`leave.probation.duration_months`).
 *
 * This is a real behaviour change from the comment in
 * leaveAccrual.service.ts ("days already accrued as PROBATION stay as
 * PROBATION") - that note was about which *type* the days are recorded
 * as, not whether unused ones survive past the window. The new
 * instruction is explicit that they don't; noted here so the change is
 * traceable rather than silently overriding the earlier decision.
 */
export function registerProbationLeaveExpiryJob() {
    registerDailyJob({
        name: "probation-leave-expiry",
        run: async () => {
            const today = new Date();
            today.setHours(0, 0, 0, 0);

            const durationMonths = await PolicyConfigService.get<number>("leave.probation.duration_months");

            const employees = await prisma.employee.findMany({
                where: { status: "ACTIVE", employmentType: EmploymentType.PROBATION, dateOfJoining: { not: null } },
                select: { EMPNO: true, dateOfJoining: true, probationEndDate: true },
            });

            for (const emp of employees) {
                if (!emp.dateOfJoining) continue;
                const effectiveEnd = emp.probationEndDate ?? addMonths(emp.dateOfJoining, durationMonths);
                if (effectiveEnd >= today) continue; // still within the probation window

                const balance = await prisma.leaveBalance.findUnique({
                    where: { employeeId_leaveType: { employeeId: emp.EMPNO, leaveType: LeaveType.PROBATION } },
                });
                if (!balance) continue;

                const remaining = round2(balance.accrued + balance.carriedForward - balance.used - balance.pending);
                if (remaining <= 0) continue;

                // Zero out only the unused portion - accrued shrinks so that
                // (accrued + carriedForward - used - pending) lands at 0,
                // leaving used/pending/carriedForward as an untouched history.
                const newAccrued = round2(balance.used + balance.pending - balance.carriedForward);
                await prisma.leaveBalance.update({
                    where: { employeeId_leaveType: { employeeId: emp.EMPNO, leaveType: LeaveType.PROBATION } },
                    data: { accrued: newAccrued },
                });

                await AuditService.logAction({
                    action: "Probation Leave Expired",
                    moduleName: "HRMS.Leave",
                    recordId: emp.EMPNO,
                    targetEmpno: emp.EMPNO,
                    entityType: "LeaveBalance",
                    entityId: `${emp.EMPNO}:PROBATION`,
                    fieldName: "accrued",
                    previousValue: { accrued: balance.accrued },
                    newValue: { accrued: newAccrued },
                });

                await NotificationService.send({
                    recipientEmployeeId: emp.EMPNO,
                    type: "probation_leave_expired",
                    title: "Your probation leave has expired",
                    body: `Your probation period ended on ${effectiveEnd.toISOString().slice(0, 10)}. ${remaining} unused probation leave day(s) have lapsed and do not carry forward.`,
                    relatedEntityType: "LeaveBalance",
                    relatedEntityId: balance.id,
                    severity: "warning",
                    requiresAction: false,
                    dedupeKey: `probation-leave-expired:${emp.EMPNO}`,
                });
            }
        },
    });
}
