import { ApprovalEntityType, ApprovalStage, ApprovalStatus, Role } from "@prisma/client";
import prisma from "../prisma/client";
import { AuditService } from "./audit.service";
import { fireAndForget } from "../utils/fireAndForget";

/**
 * Generic Approval Workflow Engine (HRMS spec Section 7). Leave, comp-off,
 * and reimbursements all configure this one state machine (who approves,
 * how many stages, what happens on full approval) instead of each
 * reimplementing approve/reject logic with its own subtly different bugs.
 *
 * Key design point directly from the spec: the approver for a MANAGER stage
 * is NOT fixed at creation time. It's resolved from the applicant's
 * *current* Employee.reportingManagerId every time someone tries to act on
 * that step, and only snapshotted into approverEmployeeId once a decision
 * is actually made - so a manager reassignment mid-flight doesn't strand a
 * pending approval, but the historical record still shows who actually
 * decided it.
 */

export class SelfApprovalError extends Error {
    constructor() {
        super("You cannot approve or reject your own request.");
        this.name = "SelfApprovalError";
    }
}

export class NotAuthorizedApproverError extends Error {
    constructor(stage: ApprovalStage) {
        super(`You are not authorized to act on the ${stage} stage of this request.`);
        this.name = "NotAuthorizedApproverError";
    }
}

/** Two decisions raced the same request and this one lost the atomic claim. */
export class AlreadyDecidedError extends Error {
    constructor() {
        super("This request was just decided by someone else.");
        this.name = "AlreadyDecidedError";
    }
}

export async function createApprovalRequest(params: {
    entityType: ApprovalEntityType;
    entityId: string;
    applicantId: string;
    stages: ApprovalStage[];
}) {
    if (params.stages.length === 0) {
        throw new Error("At least one approval stage is required.");
    }

    const result = await prisma.$transaction(async (tx) => {
        const request = await tx.approvalRequest.create({
            data: {
                entityType: params.entityType,
                entityId: params.entityId,
                applicantId: params.applicantId,
                stages: params.stages,
                status: ApprovalStatus.PENDING,
                currentStageIndex: 0,
            },
        });
        await tx.approvalStep.create({
            data: {
                approvalRequestId: request.id,
                stage: params.stages[0],
                status: ApprovalStatus.PENDING,
            },
        });
        return request;
    });
    import("./autoTasks.service").then((m) => m.AutoTasks.syncApprovals().catch(() => {}));
    return result;
}

// Manager-level logins. HR is itself a manager, so a manager (or senior) in the HR
// department is an HR approver alongside the dedicated HR role.
const MANAGER_LEVEL_ROLES: Role[] = [Role.TEAM_LEADER, Role.SENIOR_MANAGER, Role.MANAGEMENT];

/** EMPNOs of the manager-level people who head the given department. */
async function findDepartmentHeads(department: string | null | undefined, excludeEmpno: string): Promise<string[]> {
    if (!department) return [];
    const users = await prisma.user.findMany({
        where: { role: { in: MANAGER_LEVEL_ROLES } },
        select: { employee_id: true },
    });
    const ids = users.map((u) => u.employee_id).filter(Boolean) as string[];
    if (ids.length === 0) return [];
    const heads = await prisma.employee.findMany({
        where: { EMPNO: { in: ids, not: excludeEmpno }, department: { equals: department, mode: "insensitive" }, deletedAt: null },
        select: { EMPNO: true },
    });
    return heads.map((h) => h.EMPNO);
}

/** EMPNOs that can act on the HR stage: HR role plus managers in the HR department. */
async function findHrApprovers(): Promise<string[]> {
    const hrUsers = await prisma.user.findMany({
        where: { department_id: "dept-hr", role: { in: [Role.HR, ...MANAGER_LEVEL_ROLES] } },
        select: { employee_id: true },
    });
    return Array.from(new Set(hrUsers.map((u) => u.employee_id))).filter(Boolean) as string[];
}

/** The company director(s): the only people who approve a department head's leave. */
export async function findDirectors(): Promise<string[]> {
    const users = await prisma.user.findMany({ where: { role: { in: [Role.DIRECTOR, Role.MANAGEMENT] } }, select: { employee_id: true } });
    return Array.from(new Set(users.map((u) => u.employee_id))).filter(Boolean) as string[];
}

/**
 * Returns the EMPNOs currently authorized to act on the given stage for the
 * given applicant. MANAGER resolves the applicant's live reportingManagerId
 * (not a snapshot); HR/MANAGEMENT_OVERRIDE resolve to every HR-department login
 * with a linked Employee record.
 */
export async function resolveApproverCandidates(applicantId: string, stage: ApprovalStage): Promise<string[]> {
    if (stage === ApprovalStage.DIRECTOR) return findDirectors();
    if (stage === ApprovalStage.MANAGER) {
        const applicant = await prisma.employee.findUnique({
            where: { EMPNO: applicantId },
            select: { reportingManagerId: true, department: true },
        });
        // The named reporting manager, plus the heads of the applicant's department -
        // so a leave never stalls because nobody was set as reporting manager.
        const heads = await findDepartmentHeads(applicant?.department, applicantId);
        return Array.from(new Set([...(applicant?.reportingManagerId ? [applicant.reportingManagerId] : []), ...heads]));
    }

    // HR and MANAGEMENT_OVERRIDE are both HR-department-actionable stages.
    return findHrApprovers();
}

/**
 * Batch form of resolveApproverCandidates for the daily auto-task sweep: same
 * rules, two queries total instead of two per request. Returns EMPNO[] keyed by
 * request id.
 */
export async function resolveApproverCandidatesBatch(
    requests: { id: string; applicantId: string; stage: ApprovalStage | undefined }[],
): Promise<Map<string, string[]>> {
    const out = new Map<string, string[]>();
    const managerApplicants = new Set<string>();
    let needHr = false;
    let needDirector = false;
    for (const r of requests) {
        if (r.stage === ApprovalStage.MANAGER) managerApplicants.add(r.applicantId);
        else if (r.stage === ApprovalStage.DIRECTOR) needDirector = true;
        else if (r.stage) needHr = true;
    }

    const [managers, hrEmpnos] = await Promise.all([
        managerApplicants.size
            ? prisma.employee.findMany({
                  where: { EMPNO: { in: [...managerApplicants] } },
                  select: { EMPNO: true, reportingManagerId: true, department: true },
              })
            : Promise.resolve([] as { EMPNO: string; reportingManagerId: string | null; department: string | null }[]),
        needHr ? findHrApprovers() : Promise.resolve([] as string[]),
    ]);
    const directorEmpnos = needDirector ? await findDirectors() : [];

    const managerOf = new Map(managers.map((m) => [m.EMPNO, m.reportingManagerId]));
    const headsByApplicant = new Map<string, string[]>();
    for (const m of managers) headsByApplicant.set(m.EMPNO, await findDepartmentHeads(m.department, m.EMPNO));

    for (const r of requests) {
        if (!r.stage) { out.set(r.id, []); continue; }
        if (r.stage === ApprovalStage.MANAGER) {
            const mgr = managerOf.get(r.applicantId);
            out.set(r.id, Array.from(new Set([...(mgr ? [mgr] : []), ...(headsByApplicant.get(r.applicantId) ?? [])])));
        } else if (r.stage === ApprovalStage.DIRECTOR) {
            out.set(r.id, directorEmpnos);
        } else {
            out.set(r.id, hrEmpnos);
        }
    }
    return out;
}

export interface DecideApprovalStepParams {
    approvalRequestId: string;
    decidingEmpno: string;
    decidingRole: Role;
    decision: "APPROVED" | "REJECTED";
    reason?: string;
    /** Called once, inside the same transaction, only when this decision
     * fully approves the request (last stage approved). Used to apply the
     * side effect - deduct a leave balance, credit a comp-off, mark a
     * reimbursement payable - atomically with the approval itself. */
    onFullyApproved?: (tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0], request: { id: string; entityType: ApprovalEntityType; entityId: string; applicantId: string }) => Promise<void>;
}

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

/**
 * Atomically claim a pending request for a decision. The UPDATE takes the row
 * lock and re-evaluates `status = PENDING` against the latest committed row, so
 * a concurrent decision that already flipped the status (or advanced the stage)
 * matches zero rows here and its whole transaction aborts. This is the guard
 * against double-approve races (e.g. a double-click on the notification-panel
 * Quick Approve deducting a leave balance twice).
 */
async function claimRequest(tx: Tx, requestId: string, stageIndex: number): Promise<void> {
    const claimed = await tx.approvalRequest.updateMany({
        where: { id: requestId, status: ApprovalStatus.PENDING, currentStageIndex: stageIndex },
        data: { currentStageIndex: stageIndex },
    });
    if (claimed.count === 0) {
        throw new AlreadyDecidedError();
    }
}

export async function decideApprovalStep(params: DecideApprovalStepParams) {
    const request = await prisma.approvalRequest.findUnique({
        where: { id: params.approvalRequestId },
        include: { steps: true },
    });
    if (!request) {
        throw new Error("Approval request not found.");
    }
    if (request.status !== ApprovalStatus.PENDING) {
        throw new Error("This approval request has already been decided.");
    }
    if (request.applicantId === params.decidingEmpno) {
        throw new SelfApprovalError();
    }

    const currentStage = request.stages[request.currentStageIndex];
    const currentStep = request.steps.find((s) => s.stage === currentStage && s.status === ApprovalStatus.PENDING);
    if (!currentStep) {
        throw new Error("No pending step found for the current stage.");
    }

    // HR never decides a leave on its own: a department head or the director does. (HR applies leave for people through its own path.)
    const isLeave = String(request.entityType) === "LEAVE_APPLICATION";
    const isHr = params.decidingRole === Role.HR && !(isLeave && (currentStage === ApprovalStage.MANAGER || currentStage === ApprovalStage.DIRECTOR));
    if (currentStage === ApprovalStage.DIRECTOR) {
        const directors = await findDirectors();
        if (!directors.includes(params.decidingEmpno)) throw new NotAuthorizedApproverError(currentStage);
    } else if (currentStage === ApprovalStage.MANAGER && !isHr) {
        const authorized = await resolveApproverCandidates(request.applicantId, ApprovalStage.MANAGER);
        if (!authorized.includes(params.decidingEmpno)) {
            throw new NotAuthorizedApproverError(currentStage);
        }
    } else if ((currentStage === ApprovalStage.HR || currentStage === ApprovalStage.MANAGEMENT_OVERRIDE) && !isHr) {
        throw new NotAuthorizedApproverError(currentStage);
    }

    const now = new Date();

    if (params.decision === "REJECTED") {
        await prisma.$transaction(async (tx) => {
            await claimRequest(tx, request.id, request.currentStageIndex);
            await tx.approvalStep.update({
                where: { id: currentStep.id },
                data: { status: ApprovalStatus.REJECTED, approverEmployeeId: params.decidingEmpno, decidedAt: now, reason: params.reason },
            });
            await tx.approvalRequest.update({ where: { id: request.id }, data: { status: ApprovalStatus.REJECTED } });
        });

        await AuditService.logAction({
            action: `Rejected Approval (${currentStage})`,
            moduleName: "HRMS.ApprovalWorkflow",
            recordId: request.id,
            targetEmpno: request.applicantId,
            entityType: String(request.entityType),
            entityId: request.entityId,
            newValue: { stage: currentStage, decidingEmpno: params.decidingEmpno, reason: params.reason },
        });

        fireAndForget(() => import("./autoTasks.service").then((m) => m.AutoTasks.syncApprovals()), "syncApprovals");
        return { status: ApprovalStatus.REJECTED, fullyDecided: true };
    }

    const isLastStage = request.currentStageIndex === request.stages.length - 1;

    const result = await prisma.$transaction(async (tx) => {
        await claimRequest(tx, request.id, request.currentStageIndex);
        await tx.approvalStep.update({
            where: { id: currentStep.id },
            data: { status: ApprovalStatus.APPROVED, approverEmployeeId: params.decidingEmpno, decidedAt: now, reason: params.reason },
        });

        if (isLastStage) {
            await tx.approvalRequest.update({ where: { id: request.id }, data: { status: ApprovalStatus.APPROVED } });
            if (params.onFullyApproved) {
                await params.onFullyApproved(tx, request);
            }
            return { status: ApprovalStatus.APPROVED, fullyDecided: true };
        }

        const nextStage = request.stages[request.currentStageIndex + 1];
        await tx.approvalRequest.update({
            where: { id: request.id },
            data: { currentStageIndex: request.currentStageIndex + 1 },
        });
        await tx.approvalStep.create({
            data: { approvalRequestId: request.id, stage: nextStage, status: ApprovalStatus.PENDING },
        });
        return { status: ApprovalStatus.APPROVED, fullyDecided: false, nextStage };
    });

    await AuditService.logAction({
        action: `Approved Stage (${currentStage})${result.fullyDecided ? " - Fully Approved" : ""}`,
        moduleName: "HRMS.ApprovalWorkflow",
        recordId: request.id,
        targetEmpno: request.applicantId,
        entityType: String(request.entityType),
        entityId: request.entityId,
        newValue: { stage: currentStage, decidingEmpno: params.decidingEmpno, reason: params.reason },
    });

    import("./autoTasks.service").then((m) => m.AutoTasks.syncApprovals().catch(() => {}));
    return result;
}

export async function getApprovalRequestWithSteps(approvalRequestId: string) {
    return prisma.approvalRequest.findUnique({
        where: { id: approvalRequestId },
        include: { steps: { orderBy: { createdAt: "asc" } } },
    });
}

/** Pending approval requests where the given employee is currently the
 * resolved approver - used for HR/manager "my approval queue" views. */
export async function listPendingApprovalsForApprover(empno: string, role: Role): Promise<string[]> {
    const isHr = role === Role.HR;
    const pendingRequests = await prisma.approvalRequest.findMany({
        where: { status: ApprovalStatus.PENDING },
        select: { id: true, applicantId: true, stages: true, currentStageIndex: true },
    });

    const matches: string[] = [];
    const directors = await findDirectors();
    for (const req of pendingRequests) {
        const currentStage = req.stages[req.currentStageIndex];
        if (currentStage === ApprovalStage.MANAGER) {
            const candidates = await resolveApproverCandidates(req.applicantId, ApprovalStage.MANAGER);
            if (candidates.includes(empno)) matches.push(req.id);
        } else if (currentStage === ApprovalStage.DIRECTOR) {
            // Only the director decides this stage; HR sees it without being able to act (see the items list below).
            if (directors.includes(empno)) matches.push(req.id);
        } else if (isHr) {
            matches.push(req.id);
        }
    }
    return matches;
}

export type PendingApprovalItem =
    | {
          approvalRequestId: string;
          entityType: typeof ApprovalEntityType.LEAVE_APPLICATION;
          applicantId: string;
          applicantName: string;
          stage: ApprovalStage;
          createdAt: Date;
          /** False when the person may only look (HR watching a director-stage request). */
          canDecide?: boolean;
          leaveApplication: NonNullable<Awaited<ReturnType<typeof prisma.leaveApplication.findFirst>>>;
      }
    | {
          approvalRequestId: string;
          entityType: typeof ApprovalEntityType.COMP_OFF_WORK_REQUEST;
          applicantId: string;
          applicantName: string;
          stage: ApprovalStage;
          createdAt: Date;
          canDecide?: boolean;
          compOffCredit: NonNullable<Awaited<ReturnType<typeof prisma.compOffCredit.findFirst>>>;
      };

/**
 * The unified "my approval queue" view (HRMS spec Section 7 / 5.7.6): every
 * pending item this employee can currently act on, across every entity type
 * the approval engine drives - not just leave. `listPendingApprovalsForMe`
 * (leaveController) predates this and only ever joined LeaveApplication,
 * which silently dropped comp-off work requests from a manager's queue even
 * though the underlying engine already tracked them generically. Reimbursement
 * is intentionally excluded - that feature doesn't exist yet.
 */
export async function listPendingApprovalItemsForApprover(empno: string, role: Role): Promise<PendingApprovalItem[]> {
    const deciding = new Set(await listPendingApprovalsForApprover(empno, role));
    const watching: string[] = [];
    if (role === Role.HR) {
        const pending = await prisma.approvalRequest.findMany({ where: { status: ApprovalStatus.PENDING }, select: { id: true, stages: true, currentStageIndex: true } });
        for (const p of pending) if (p.stages[p.currentStageIndex] === ApprovalStage.DIRECTOR && !deciding.has(p.id)) watching.push(p.id);
    }
    const requestIds = [...deciding, ...watching];
    if (requestIds.length === 0) return [];

    const requests = await prisma.approvalRequest.findMany({
        where: { id: { in: requestIds } },
        include: { applicant: { select: { name: true } } },
    });

    const leaveRequestIds = requests.filter((r) => r.entityType === ApprovalEntityType.LEAVE_APPLICATION).map((r) => r.id);
    const compOffRequestIds = requests.filter((r) => r.entityType === ApprovalEntityType.COMP_OFF_WORK_REQUEST).map((r) => r.id);

    const [leaveApps, compOffCredits] = await Promise.all([
        leaveRequestIds.length ? prisma.leaveApplication.findMany({ where: { approvalRequestId: { in: leaveRequestIds } } }) : Promise.resolve([]),
        compOffRequestIds.length ? prisma.compOffCredit.findMany({ where: { workApprovalRequestId: { in: compOffRequestIds } } }) : Promise.resolve([]),
    ]);

    const leaveByRequestId = new Map(leaveApps.map((a) => [a.approvalRequestId as string, a]));
    const compOffByRequestId = new Map(compOffCredits.map((c) => [c.workApprovalRequestId as string, c]));

    const items: PendingApprovalItem[] = [];
    for (const r of requests) {
        const stage = r.stages[r.currentStageIndex];
        if (r.entityType === ApprovalEntityType.LEAVE_APPLICATION) {
            const app = leaveByRequestId.get(r.id);
            if (!app) continue;
            items.push({ approvalRequestId: r.id, entityType: ApprovalEntityType.LEAVE_APPLICATION, applicantId: r.applicantId, applicantName: r.applicant.name, stage, createdAt: r.createdAt, leaveApplication: app });
        } else if (r.entityType === ApprovalEntityType.COMP_OFF_WORK_REQUEST) {
            const credit = compOffByRequestId.get(r.id);
            if (!credit) continue;
            items.push({ approvalRequestId: r.id, entityType: ApprovalEntityType.COMP_OFF_WORK_REQUEST, applicantId: r.applicantId, applicantName: r.applicant.name, stage, createdAt: r.createdAt, compOffCredit: credit });
        }
    }
    return items
        .map((i) => ({ ...i, canDecide: deciding.has(i.approvalRequestId) }))
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
}
