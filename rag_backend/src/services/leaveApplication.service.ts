import { inform, isManagerApplicant } from "./seniorOnly.service";
import { leaveLabel } from "../utils/leaveLabel";
import { LeaveType, LeaveApplicationStatus, ApprovalEntityType, ApprovalStage, EmploymentType, Gender } from "@prisma/client";
import prisma from "../prisma/client";
import { PolicyConfigService } from "./policyConfig.service";
import { AuditService } from "./audit.service";
import { createApprovalRequest, decideApprovalStep, resolveApproverCandidates } from "./approvalWorkflow.service";
import { NotificationService } from "./notification.service";
import { registerQuickDecider } from "./notificationActions";

/** Leave types that draw down a pooled LeaveBalance row. Comp-off uses
 * CompOffCredit instead; maternity/paternity/miscarriage are statutory
 * event-based grants that don't draw against a pre-accrued pool (spec 6.7:
 * "these leave types don't draw against the standard CL/SL/EL balances"). */
const BALANCE_TRACKED_TYPES: LeaveType[] = [LeaveType.CL, LeaveType.SL, LeaveType.EL, LeaveType.PMS, LeaveType.PROBATION];

/** Leave types subject to the monthly planned-leave cap / advance-notice rule. */
const PLANNED_CAP_TYPES: LeaveType[] = [LeaveType.CL, LeaveType.SL, LeaveType.EL];

export class LeaveValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "LeaveValidationError";
    }
}

function startOfDay(d: Date): Date {
    const copy = new Date(d);
    copy.setHours(0, 0, 0, 0);
    return copy;
}

function daysBetweenInclusive(start: Date, end: Date): number {
    const ms = startOfDay(end).getTime() - startOfDay(start).getTime();
    return Math.round(ms / (1000 * 60 * 60 * 24)) + 1;
}

export function computeLeaveDays(startDate: Date, endDate: Date, halfDay: boolean): number {
    if (halfDay) {
        if (startOfDay(startDate).getTime() !== startOfDay(endDate).getTime()) {
            throw new LeaveValidationError("Half-day leave needs to have the same start and end date.");
        }
        return 0.5;
    }
    return daysBetweenInclusive(startDate, endDate);
}

async function getAvailableBalance(employeeId: string, leaveType: LeaveType): Promise<number> {
    const balance = await prisma.leaveBalance.findUnique({ where: { employeeId_leaveType: { employeeId, leaveType } } });
    if (!balance) return 0;
    return balance.accrued + balance.carriedForward - balance.used - balance.pending;
}

interface SubmitLeaveApplicationParams {
    employeeId: string;
    leaveType: LeaveType;
    startDate: Date;
    endDate: Date;
    halfDay: boolean;
    /** FIRST or SECOND half, when halfDay is true. */
    halfDaySession?: "FIRST" | "SECOND" | null;
    reason?: string;
    /** True only when HR is entering a past-dated regularization - the
     * employee self-service path must never set this. */
    allowPastDate?: boolean;
    /** Set only when HR applies on a person's behalf: the leave is approved straight away (no manager stage). */
    approvedByHrEmpno?: string;
    createdBy?: string;
    /** Required when leaveType is COMP_OFF - which specific earned credit
     * is being consumed. Comp-off never draws from a pooled LeaveBalance. */
    compOffCreditId?: string;
}

async function submitOneLeave(params: SubmitLeaveApplicationParams) {
    const employee = await prisma.employee.findUnique({ where: { EMPNO: params.employeeId } });
    if (!employee) {
        throw new LeaveValidationError("Employee not found.");
    }

    const today = startOfDay(new Date());
    if (startOfDay(params.startDate) < today && !params.allowPastDate) {
        throw new LeaveValidationError("Past-dated leave applications can only be entered by HR for regularization.");
    }
    if (startOfDay(params.endDate) < startOfDay(params.startDate)) {
        throw new LeaveValidationError("End date can't yet be before start date.");
    }

    // Gender gating (spec 5.7.3 / 6.7).
    if (params.leaveType === LeaveType.PMS && employee.gender !== Gender.FEMALE) {
        throw new LeaveValidationError("Female PMS Leave is only applicable for female employees.");
    }
    if ((params.leaveType === LeaveType.MATERNITY || params.leaveType === LeaveType.MISCARRIAGE) && employee.gender !== Gender.FEMALE) {
        throw new LeaveValidationError(`${params.leaveType === LeaveType.MATERNITY ? "Maternity" : "Miscarriage"} leave is only applicable for female employees.`);
    }

    // Probation employees get only the PROBATION pool - no EL, no SL/CL/PMS
    // proper (spec 5.7.5, Section 2 confirmed interpretation).
    if (employee.employmentType === EmploymentType.PROBATION) {
        if (params.leaveType === LeaveType.EL) {
            throw new LeaveValidationError("Employees on probation do not have Earned Leave access.");
        }
    }

    // Comp-off: validate the specific credit up front (never a pooled
    // balance). No encashment, no partial use - one credit == one day off.
    // A leave type HR has switched off cannot be applied for.
    const switchKey = ({ CL: "leave.cl.enabled", SL: "leave.sl.enabled", EL: "leave.el.enabled", COMP_OFF: "leave.comp_off.enabled", PMS: "leave.pms.enabled", MATERNITY: "leave.maternity.enabled", PATERNITY: "leave.paternity.enabled", MISCARRIAGE: "leave.miscarriage.enabled" } as Record<string, string>)[params.leaveType as string];
    if (switchKey && (await PolicyConfigService.get<boolean>(switchKey)) === false) {
        throw new LeaveValidationError("This type of leave is switched off at the moment. Please choose another type or ask HR.");
    }

    let compOffCredit: { id: string; expiryDate: Date | null } | null = null;
    if (params.leaveType === LeaveType.COMP_OFF) {
        if (!params.compOffCreditId) {
            throw new LeaveValidationError("compOffCreditId is required for comp-off leave.");
        }
        const credit = await prisma.compOffCredit.findUnique({ where: { id: params.compOffCreditId } });
        if (!credit || credit.employeeId !== params.employeeId) {
            throw new LeaveValidationError("We couldn't find comp-off credit. It may have been moved or removed.");
        }
        if (credit.status !== "CREDITED") {
            throw new LeaveValidationError(`This comp-off credit is not available (status: ${credit.status}).`);
        }
        if (credit.expiryDate && credit.expiryDate < today) {
            throw new LeaveValidationError("This comp-off credit has ended.");
        }
        if (startOfDay(params.startDate).getTime() !== startOfDay(params.endDate).getTime()) {
            throw new LeaveValidationError("A single comp-off credit can only be used for one day.");
        }
        compOffCredit = credit;
    }

    const requestedDays = computeLeaveDays(params.startDate, params.endDate, params.halfDay);

    // Overlap check against this employee's own PENDING/APPROVED applications.
    const overlapping = await prisma.leaveApplication.findFirst({
        where: {
            employeeId: params.employeeId,
            status: { in: [LeaveApplicationStatus.PENDING, LeaveApplicationStatus.APPROVED] },
            startDate: { lte: params.endDate },
            endDate: { gte: params.startDate },
        },
    });
    if (overlapping) {
        throw new LeaveValidationError("This date range overlaps an existing pending or approved leave application.");
    }

    // Balance is settled by submitLeaveApplication, which sends whatever the balance cannot cover to unpaid leave.

    // Planned-leave cap + advance-notice rule (comp-off explicitly excluded
    // per confirmed policy; maternity/paternity/miscarriage are statutory
    // grants, not discretionary "planned leave" in this sense).
    let isPlannedOverride = false;
    if (PLANNED_CAP_TYPES.includes(params.leaveType) && !params.allowPastDate) {
        const capDays = await PolicyConfigService.get<number>("leave.planned_leave.monthly_cap_days");
        const minNoticeDays = await PolicyConfigService.get<number>("leave.planned_leave.min_advance_notice_days");

        const monthStart = new Date(params.startDate.getFullYear(), params.startDate.getMonth(), 1);
        const monthEnd = new Date(params.startDate.getFullYear(), params.startDate.getMonth() + 1, 0);
        const existingThisMonth = await prisma.leaveApplication.findMany({
            where: {
                employeeId: params.employeeId,
                status: { in: [LeaveApplicationStatus.PENDING, LeaveApplicationStatus.APPROVED] },
                leaveType: { in: PLANNED_CAP_TYPES },
                startDate: { gte: monthStart, lte: monthEnd },
            },
        });
        const existingDaysThisMonth = existingThisMonth.reduce((sum, a) => sum + computeLeaveDays(a.startDate, a.endDate, a.halfDay), 0);

        const noticeDays = Math.floor((startOfDay(params.startDate).getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        const exceedsCap = existingDaysThisMonth + requestedDays > capDays;
        const insufficientNotice = noticeDays < minNoticeDays;

        if (exceedsCap || insufficientNotice) {
            isPlannedOverride = true;
        }
    }

    // Who approves, in order. A person under a department head: the head first, then HR (Dipali). A department head or
    // anyone senior: the director. A person with no head set: HR. "DEPARTMENT_HEAD" in Policy Configuration stops after the head.
    const stagesConfig = await PolicyConfigService.get<string>("leave.approval.stages");
    const applicantUser = await prisma.user.findFirst({ where: { employee_id: params.employeeId }, select: { role: true } });
    const heads = await resolveApproverCandidates(params.employeeId, ApprovalStage.MANAGER);
    const isHead = !!applicantUser && ["TEAM_LEADER", "HR", "SENIOR_MANAGER", "MANAGEMENT", "ADMIN", "DIRECTOR"].includes(String(applicantUser.role));
    let baseStages: ApprovalStage[];
    if (isHead) baseStages = [ApprovalStage.DIRECTOR];
    else if (heads.length === 0) baseStages = [ApprovalStage.HR];
    else if (stagesConfig === "DEPARTMENT_HEAD") baseStages = [ApprovalStage.MANAGER];
    else if (stagesConfig === "HR") baseStages = [ApprovalStage.HR];
    else baseStages = [ApprovalStage.MANAGER, ApprovalStage.HR];
    const stages = isPlannedOverride && !isHead && !["DEPARTMENT_HEAD", "MANAGER_THEN_HR"].includes(String(stagesConfig)) ? [ApprovalStage.MANAGEMENT_OVERRIDE, ...baseStages] : baseStages;

    const application = await prisma.$transaction(async (tx) => {
        const app = await tx.leaveApplication.create({
            data: {
                employeeId: params.employeeId,
                leaveType: params.leaveType,
                startDate: params.startDate,
                endDate: params.endDate,
                halfDay: params.halfDay,
                halfDaySession: params.halfDay ? (params.halfDaySession ?? null) : null,
                reason: params.reason,
                status: LeaveApplicationStatus.PENDING,
                isPlannedOverride,
                createdBy: params.createdBy,
                compOffCreditId: compOffCredit?.id,
            },
        });

        const approvalRequest = await createApprovalRequest({
            entityType: ApprovalEntityType.LEAVE_APPLICATION,
            entityId: app.id,
            applicantId: params.employeeId,
            stages,
        });

        await tx.leaveApplication.update({ where: { id: app.id }, data: { approvalRequestId: approvalRequest.id } });

        if (compOffCredit) {
            // Reserve the credit immediately so a second application can't
            // also claim it while this one is pending - the same race
            // protection getAvailableBalance gives pooled leave types.
            const reserved = await tx.compOffCredit.updateMany({
                where: { id: compOffCredit.id, status: "CREDITED" },
                data: { status: "USED", usedInApplicationId: app.id },
            });
            if (reserved.count === 0) {
                throw new LeaveValidationError("This comp-off credit was just claimed by another application.");
            }
        }

        if (BALANCE_TRACKED_TYPES.includes(params.leaveType)) {
            await tx.leaveBalance.upsert({
                where: { employeeId_leaveType: { employeeId: params.employeeId, leaveType: params.leaveType } },
                create: { employeeId: params.employeeId, leaveType: params.leaveType, pending: requestedDays },
                update: { pending: { increment: requestedDays } },
            });
        }

        return { ...app, approvalRequestId: approvalRequest.id };
    });

    await AuditService.logAction({
        action: "Applied for Leave",
        moduleName: "HRMS.Leave",
        recordId: application.id,
        targetEmpno: employee.EMPNO,
        entityType: "LeaveApplication",
        entityId: application.id,
        newValue: { leaveType: params.leaveType, startDate: params.startDate, endDate: params.endDate, requestedDays, isPlannedOverride },
    });

    // HR may record a staff member's leave as approved; a manager's goes to senior management like any other.
    if (params.approvedByHrEmpno && !(await isManagerApplicant(params.employeeId))) {
        return approveLeaveOnBehalf(application.id, params.approvedByHrEmpno);
    }

    // Whoever runs leave in HR hears of every application, also when it is not theirs to approve.
    if (stages[0] !== ApprovalStage.HR) {
        await inform("leave", { title: `${employee.name.trim()} applied for leave`, body: `${requestedDays} day(s) of ${leaveLabel(params.leaveType)} leave, ${params.startDate.toISOString().slice(0, 10)} to ${params.endDate.toISOString().slice(0, 10)}. ${stages[0] === ApprovalStage.DIRECTOR ? "Senior management" : "The department head"} decides.`, entityType: "LeaveApplication", entityId: application.id, key: `leave-hr-fyi:${application.id}` }, [params.employeeId]);
    }

// Tell whoever has to decide first (the head, HR or the director), not just the named reporting manager.
    await notifyStageApprovers(application.id, params.employeeId, employee.name, stages[0], requestedDays, params.leaveType, params.startDate, params.endDate);

    return application;
}

const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);

/**
 * Applies for leave. When the balance of the chosen kind cannot cover every day, the days it can cover stay as that
 * kind and the rest become unpaid leave: the person still gets the leave, the extra days are simply not paid. Each part
 * is its own application, so the leave table, the calendar and pay all show it for what it is.
 */
export async function submitLeaveApplication(params: SubmitLeaveApplicationParams) {
    if (!BALANCE_TRACKED_TYPES.includes(params.leaveType)) return submitOneLeave(params);
    const requested = computeLeaveDays(params.startDate, params.endDate, params.halfDay);
    const available = await getAvailableBalance(params.employeeId, params.leaveType);
    if (available >= requested) return submitOneLeave(params);

    const paidDays = params.halfDay ? 0 : Math.max(0, Math.floor(available));
    const note = "Not enough balance, so the extra days are unpaid.";
    const reason = [params.reason, note].filter(Boolean).join(" ");
    if (paidDays === 0) {
        const app = await submitOneLeave({ ...params, leaveType: LeaveType.UNPAID, reason });
        return { ...app, convertedToUnpaid: requested, paidDays: 0 };
    }
    const paid = await submitOneLeave({ ...params, endDate: addDays(params.startDate, paidDays - 1), halfDay: false, halfDaySession: null });
    try {
        await submitOneLeave({ ...params, leaveType: LeaveType.UNPAID, startDate: addDays(params.startDate, paidDays), halfDay: false, halfDaySession: null, reason, compOffCreditId: undefined });
    } catch (e) {
        // The paid part is already filed; say plainly what did not go through rather than hiding it.
        throw new LeaveValidationError(`The ${paidDays} paid day(s) were applied, but the unpaid days could not be: ${e instanceof Error ? e.message : "unknown error"}`);
    }
    return { ...paid, convertedToUnpaid: requested - paidDays, paidDays };
}

export async function decideLeaveApplication(params: {
    leaveApplicationId: string;
    decidingEmpno: string;
    decidingRole: "EMPLOYEE" | "HR" | "ADMIN" | "DIRECTOR";
    decision: "APPROVED" | "REJECTED";
    reason?: string;
}) {
    const application = await prisma.leaveApplication.findUnique({ where: { id: params.leaveApplicationId } });
    if (!application || !application.approvalRequestId) {
        throw new LeaveValidationError("We couldn't find leave application. It may have been moved or removed.");
    }
    if (application.status !== LeaveApplicationStatus.PENDING) {
        throw new LeaveValidationError("This leave application has already been decided.");
    }

    const requestedDays = computeLeaveDays(application.startDate, application.endDate, application.halfDay);

    const result = await decideApprovalStep({
        approvalRequestId: application.approvalRequestId,
        decidingEmpno: params.decidingEmpno,
        decidingRole: params.decidingRole as any,
        decision: params.decision,
        reason: params.reason,
        onFullyApproved: async (tx) => {
            // Re-check balance at approval time (spec 5.7 test case: two
            // concurrent applications racing the same balance must not both
            // clear past the actual balance) - this whole callback runs
            // inside decideApprovalStep's transaction, so the read+write
            // below is atomic with the approval itself.
            if (BALANCE_TRACKED_TYPES.includes(application.leaveType)) {
                const balance = await tx.leaveBalance.findUnique({
                    where: { employeeId_leaveType: { employeeId: application.employeeId, leaveType: application.leaveType } },
                });
                const available = (balance?.accrued ?? 0) + (balance?.carriedForward ?? 0) - (balance?.used ?? 0);
                if (available < requestedDays) {
                    throw new LeaveValidationError(`Cannot approve: ${application.employeeId}'s ${application.leaveType} balance dropped below the requested amount since submission.`);
                }
                await tx.leaveBalance.update({
                    where: { employeeId_leaveType: { employeeId: application.employeeId, leaveType: application.leaveType } },
                    data: { used: { increment: requestedDays }, pending: { decrement: requestedDays } },
                });
            }
            await tx.leaveApplication.update({
                where: { id: application.id, status: LeaveApplicationStatus.PENDING },
                data: { status: LeaveApplicationStatus.APPROVED, decidedAt: new Date() },
            });
        },
    });

    if (result.status === "REJECTED") {
        await prisma.$transaction(async (tx) => {
            await tx.leaveApplication.update({ where: { id: application.id, status: LeaveApplicationStatus.PENDING }, data: { status: LeaveApplicationStatus.REJECTED, decidedAt: new Date() } });
            if (BALANCE_TRACKED_TYPES.includes(application.leaveType)) {
                await tx.leaveBalance.update({
                    where: { employeeId_leaveType: { employeeId: application.employeeId, leaveType: application.leaveType } },
                    data: { pending: { decrement: requestedDays } },
                });
            }
            if (application.compOffCreditId) {
                // Release the reservation - the credit is usable again
                // (still subject to its original expiry).
                await tx.compOffCredit.update({
                    where: { id: application.compOffCreditId },
                    data: { status: "CREDITED", usedInApplicationId: null },
                });
            }
        });
    }

    // Approved by this stage but another stage is still to come (the head approved, HR is next): tell the next approvers and the applicant.
    if (!result.fullyDecided && (result as { nextStage?: ApprovalStage }).nextStage) {
        const emp = await prisma.employee.findUnique({ where: { EMPNO: application.employeeId }, select: { name: true } });
        await notifyStageApprovers(
            application.id, application.employeeId, emp?.name?.trim() ?? application.employeeId,
            (result as { nextStage: ApprovalStage }).nextStage, requestedDays, String(application.leaveType), application.startDate, application.endDate,
        );
        await NotificationService.send({
            recipientEmployeeId: application.employeeId, type: "leave_progress",
            title: "Your leave was approved by your department head", body: "It is now with HR for the final approval.",
            relatedEntityType: "LeaveApplication", relatedEntityId: application.id, dedupeKey: `leave-progress:${application.id}`,
        }).catch(() => undefined);
    }

    // A fully approved leave is now paid leave: the payslip and the leave balance follow it.
    if (result.fullyDecided && result.status === "APPROVED") {
        try {
            const { clearArrearsCache } = await import("./arrears.service");
            clearArrearsCache();
            const { markPayrollDirty } = await import("./payrollRefreshQueue");
            markPayrollDirty([application.employeeId], application.startDate);
        } catch { /* payroll catches up on the next change */ }
    }
    if (result.fullyDecided) {
        const who = await prisma.employee.findUnique({ where: { EMPNO: application.employeeId }, select: { name: true } });
        await inform("leave", { title: `Leave ${result.status.toLowerCase()}: ${who?.name?.trim() ?? application.employeeId}`, body: `${leaveLabel(application.leaveType)} leave, ${application.startDate.toISOString().slice(0, 10)} to ${application.endDate.toISOString().slice(0, 10)}.`, entityType: "LeaveApplication", entityId: application.id, key: `leave-hr-done:${application.id}` }, [application.employeeId, params.decidingEmpno]);
        await NotificationService.send({
            recipientEmployeeId: application.employeeId,
            type: result.status === "APPROVED" ? "leave_approved" : "leave_rejected",
            title: result.status === "APPROVED" ? "Your leave was approved" : "Your leave wasn't approved.",
            body: `Your ${leaveLabel(application.leaveType)} leave application (${application.startDate.toISOString().slice(0, 10)} to ${application.endDate.toISOString().slice(0, 10)}) was ${result.status.toLowerCase()}.${params.reason ? ` Reason: ${params.reason}` : ""}`,
            relatedEntityType: "LeaveApplication",
            relatedEntityId: application.id,
            severity: result.status === "APPROVED" ? "info" : "warning",
            requiresAction: false,
            dedupeKey: `leave-decided:${application.id}`,
        });
    }

    return result;
}

export async function getLeaveBalances(employeeId: string) {
    return prisma.leaveBalance.findMany({ where: { employeeId } });
}

// Inline decide from the notification panel (registry in notificationActions.ts).
registerQuickDecider("leave_approval_pending", async (leaveApplicationId, ctx) => {
    await decideLeaveApplication({
        leaveApplicationId,
        decidingEmpno: ctx.empno,
        decidingRole: ctx.role,
        decision: ctx.decision,
        reason: ctx.remark,
    });
});

/**
 * Org-wide leave overview for HR/Admin (HRMS spec 5.7.6): every active
 * employee's current CL/SL/EL balance, whether they're on approved leave
 * today, and how many applications are still pending a decision. This is a
 * browse/report view, distinct from the approval queue (action-oriented)
 * and from an employee's own "my leave" self-service page.
 */
export async function getOrgLeaveOverview() {
    const today = startOfDay(new Date());
    const employees = await prisma.employee.findMany({
        where: { status: "ACTIVE" },
        select: { EMPNO: true, name: true, department: true, designation: true },
        orderBy: { name: "asc" },
    });
    if (employees.length === 0) return [];

    const empnos = employees.map((e) => e.EMPNO);
    const [balances, onLeaveToday, pendingCounts] = await Promise.all([
        prisma.leaveBalance.findMany({ where: { employeeId: { in: empnos }, leaveType: { in: BALANCE_TRACKED_TYPES } } }),
        prisma.leaveApplication.findMany({
            where: { employeeId: { in: empnos }, status: LeaveApplicationStatus.APPROVED, startDate: { lte: today }, endDate: { gte: today } },
            select: { employeeId: true },
        }),
        prisma.leaveApplication.groupBy({
            by: ["employeeId"],
            where: { employeeId: { in: empnos }, status: LeaveApplicationStatus.PENDING },
            _count: { _all: true },
        }),
    ]);

    const balancesByEmployee = new Map<string, typeof balances>();
    for (const b of balances) {
        if (!balancesByEmployee.has(b.employeeId)) balancesByEmployee.set(b.employeeId, []);
        balancesByEmployee.get(b.employeeId)!.push(b);
    }
    const onLeaveSet = new Set(onLeaveToday.map((a) => a.employeeId));
    const pendingByEmployee = new Map(pendingCounts.map((p) => [p.employeeId, p._count._all]));

    return employees.map((emp) => {
        const empBalances = balancesByEmployee.get(emp.EMPNO) ?? [];
        const balanceByType: Record<string, number> = {};
        for (const type of BALANCE_TRACKED_TYPES) {
            const row = empBalances.find((b) => b.leaveType === type);
            balanceByType[type] = row ? row.accrued + row.carriedForward - row.used - row.pending : 0;
        }
        return {
            empNo: emp.EMPNO,
            name: emp.name,
            department: emp.department,
            designation: emp.designation,
            balances: balanceByType,
            totalLeft: Object.values(balanceByType).reduce((sum, v) => sum + v, 0),
            onLeaveToday: onLeaveSet.has(emp.EMPNO),
            pendingApplications: pendingByEmployee.get(emp.EMPNO) ?? 0,
        };
    });
}

/**
 * F4: every leave application org-wide, for HR's search/filter table -
 * distinct from getOrgLeaveOverview above (per-employee balance summary)
 * and from the action-oriented approval queue (only items awaiting a
 * decision). Carries the current approval stage for still-pending
 * applications so the table can show whether it's sitting with the
 * manager or with HR (F4: "HR cannot approve before the manager").
 */
export async function getAllLeaveApplicationsForHr() {
    const applications = await prisma.leaveApplication.findMany({
        include: { employee: { select: { name: true, department: true } } },
        orderBy: { appliedAt: "desc" },
    });

    const pendingRequestIds = applications
        .filter((a) => a.status === LeaveApplicationStatus.PENDING && a.approvalRequestId)
        .map((a) => a.approvalRequestId as string);
    const requests = pendingRequestIds.length
        ? await prisma.approvalRequest.findMany({
              where: { id: { in: pendingRequestIds } },
              select: { id: true, stages: true, currentStageIndex: true },
          })
        : [];
    const stageByRequestId = new Map(requests.map((r) => [r.id, r.stages[r.currentStageIndex]] as const));

    return applications.map((a) => ({
        id: a.id,
        empNo: a.employeeId,
        employeeName: a.employee.name,
        department: a.employee.department,
        leaveType: a.leaveType,
        startDate: a.startDate,
        endDate: a.endDate,
        halfDay: a.halfDay,
        reason: a.reason,
        status: a.status,
        stage: a.approvalRequestId ? stageByRequestId.get(a.approvalRequestId) ?? null : null,
        appliedAt: a.appliedAt,
    }));
}

const REMINDER_COOLDOWN_MS = 12 * 60 * 60 * 1000;

/**
 * F3.4: the applicant nudges whoever currently holds their pending
 * application - the reporting manager at stage 1, every HR user at stage
 * 2 - with a preconfigured template or their own message. Rate-limited to
 * once per 12h per application by checking the most recent "leave_reminder"
 * notification for it, not a dedupeKey (that suppresses exact repeats
 * forever; this needs a rolling window).
 */
export async function remindCurrentApprover(
    applicationId: string,
    empno: string,
    customMessage?: string
): Promise<void> {
    const application = await prisma.leaveApplication.findUnique({ where: { id: applicationId } });
    if (!application || application.employeeId !== empno) {
        throw new LeaveValidationError("We couldn't find leave application. It may have been moved or removed.");
    }
    if (application.status !== LeaveApplicationStatus.PENDING || !application.approvalRequestId) {
        throw new LeaveValidationError("This application is not pending approval.");
    }

    const recent = await prisma.notification.findFirst({
        where: { type: "leave_reminder", relatedEntityId: applicationId },
        orderBy: { createdAt: "desc" },
    });
    if (recent && Date.now() - recent.createdAt.getTime() < REMINDER_COOLDOWN_MS) {
        throw new LeaveValidationError("A reminder was already sent for this application recently - please wait before sending another.");
    }

    const request = await prisma.approvalRequest.findUnique({ where: { id: application.approvalRequestId } });
    if (!request) throw new LeaveValidationError("Approval request not found.");

    const currentStage = request.stages[request.currentStageIndex];
    let approverEmpnos: string[];
    if (currentStage === ApprovalStage.MANAGER) {
        approverEmpnos = await resolveApproverCandidates(request.applicantId, ApprovalStage.MANAGER);
    } else {
        const hrUsers = await prisma.user.findMany({ where: { role: "HR", department_id: "dept-hr" }, select: { employee_id: true } });
        approverEmpnos = Array.from(new Set(hrUsers.map((u) => u.employee_id))).filter((x): x is string => !!x);
    }
    if (approverEmpnos.length === 0) return;

    const applicant = await prisma.employee.findUnique({ where: { EMPNO: empno }, select: { name: true } });
    const applicantName = applicant?.name ?? empno;
    const trimmedMessage = customMessage?.trim();
    const body = trimmedMessage
        ? trimmedMessage
        : `${applicantName}'s leave application has been waiting for your decision - please review when you can.`;

    await Promise.all(
        approverEmpnos.map((recipientEmployeeId) =>
            NotificationService.send({
                recipientEmployeeId,
                type: "leave_reminder",
                title: `Reminder: ${applicantName}'s leave is awaiting your approval`,
                body,
                relatedEntityType: "LeaveApplication",
                relatedEntityId: applicationId,
                severity: "info",
                requiresAction: true,
                // Unique per send - the 12h throttle above is the real
                // dedupe; this field is just required on NotificationInput.
                dedupeKey: `leave-reminder:${applicationId}:${recipientEmployeeId}:${Date.now()}`,
            })
        )
    );
}

/**
 * HR applies leave for someone and it is approved and applied at once: the approval request is closed as approved,
 * the balance is reduced, attendance and payroll pick the days up as leave. Only HR reaches this (the route is HR only).
 */
export async function approveLeaveOnBehalf(leaveApplicationId: string, hrEmpno: string) {
    const app = await prisma.leaveApplication.findUnique({ where: { id: leaveApplicationId } });
    if (!app || !app.approvalRequestId) throw new LeaveValidationError("We couldn't find leave application. It may have been moved or removed.");
    if (app.status !== LeaveApplicationStatus.PENDING) throw new LeaveValidationError("This leave application has already been decided.");
    const days = computeLeaveDays(app.startDate, app.endDate, app.halfDay);

    const done = await prisma.$transaction(async (tx) => {
        if (BALANCE_TRACKED_TYPES.includes(app.leaveType)) {
            const balance = await tx.leaveBalance.findUnique({ where: { employeeId_leaveType: { employeeId: app.employeeId, leaveType: app.leaveType } } });
            const available = (balance?.accrued ?? 0) + (balance?.carriedForward ?? 0) - (balance?.used ?? 0);
            if (available < days) {
                throw new LeaveValidationError(`${app.employeeId} has only ${Math.max(0, Math.round(available * 100) / 100)} day(s) of ${app.leaveType} left, so ${days} day(s) cannot be applied.`);
            }
            await tx.leaveBalance.update({
                where: { employeeId_leaveType: { employeeId: app.employeeId, leaveType: app.leaveType } },
                data: { used: { increment: days }, pending: { decrement: days } },
            });
        }
        await tx.approvalRequest.update({ where: { id: app.approvalRequestId! }, data: { status: "APPROVED" as any } });
        return tx.leaveApplication.update({ where: { id: app.id }, data: { status: LeaveApplicationStatus.APPROVED, decidedAt: new Date() } });
    });

    await AuditService.logAction({
        action: "HR applied and approved leave on behalf",
        moduleName: "HRMS.Leave",
        recordId: app.id,
        targetEmpno: app.employeeId,
        entityType: "LeaveApplication",
        entityId: app.id,
        newValue: { leaveType: app.leaveType, startDate: app.startDate, endDate: app.endDate, days, by: hrEmpno },
    });
    await NotificationService.send({
        recipientEmployeeId: app.employeeId,
        type: "leave_approved",
        title: "Leave was applied for you",
        body: `HR applied ${days} day(s) of ${leaveLabel(app.leaveType)} leave for you (${app.startDate.toISOString().slice(0, 10)} to ${app.endDate.toISOString().slice(0, 10)}).`,
        relatedEntityType: "LeaveApplication",
        relatedEntityId: app.id,
        severity: "info",
        requiresAction: false,
        dedupeKey: `leave-hr-applied:${app.id}`,
    }).catch(() => undefined);
    try {
        const { clearArrearsCache } = await import("./arrears.service");
        clearArrearsCache();
        const { markPayrollDirty } = await import("./payrollRefreshQueue");
        markPayrollDirty([app.employeeId], app.startDate);
    } catch { /* payroll refreshes on its own schedule */ }
    return done;
}

/** Tells everyone who may decide the given stage that a leave is waiting for them. */
async function notifyStageApprovers(applicationId: string, applicantId: string, applicantName: string, stage: ApprovalStage, days: number, leaveType: string, start: Date, end: Date): Promise<void> {
    try {
        const who = (await resolveApproverCandidates(applicantId, stage)).filter((e) => e !== applicantId);
        const label = leaveLabel(leaveType);
        for (const id of who) {
            await NotificationService.send({
                recipientEmployeeId: id, type: "leave_approval_pending",
                title: `Leave request from ${applicantName}`,
                body: `${applicantName} applied for ${days} day(s) of ${label} leave (${start.toISOString().slice(0, 10)} to ${end.toISOString().slice(0, 10)}).${stage === ApprovalStage.HR ? " The department head has approved it." : ""}`,
                relatedEntityType: "LeaveApplication", relatedEntityId: applicationId, severity: "info", requiresAction: true,
                dedupeKey: `leave-pending:${applicationId}:${stage}:${id}`,
            }).catch(() => undefined);
        }
    } catch (e) { console.error("[leave] could not notify approvers:", e); }
}
