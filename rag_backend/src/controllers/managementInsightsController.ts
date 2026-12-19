import { askSeniors } from "../services/seniorOnly.service";
import { Response, NextFunction } from "express";
import prisma from "../prisma/client";
import { HrmsRequest, isHrDepartmentUser } from "../middleware/rbac";
import { getAccessTier, resolveVisibleEmpnos } from "../middleware/accessScope";
import { getManagementDeep } from "../services/managementDeep.service";
import { getManagementInsights, listReminderRecipients, getDepartmentDetail, getEmployeeDetail } from "../services/managementInsights.service";
import { NotificationService } from "../services/notification.service";
import { updateGrievanceStatus } from "../services/grievance.service";
import { AuditService } from "../services/audit.service";
import { computePerformance, SCORE_FORMULA } from "../services/performanceScore.service";

/** Management Insights belong to senior management only: HR and department heads are not senior. */
export const requireSenior = (req: HrmsRequest, res: Response, next: NextFunction) => {
    if (!req.user?.id) return res.status(401).json({ success: false, message: "Authentication required" });
    if (getAccessTier(req) !== "SENIOR") return res.status(403).json({ success: false, message: "Management Insights are for senior management." });
    next();
};

const wrap = (fn: (req: HrmsRequest, res: Response) => Promise<unknown>) => async (req: HrmsRequest, res: Response) => {
    try {
        await fn(req, res);
    } catch (e) {
        console.error("Insights error:", e);
        res.status(500).json({ success: false, message: "We couldn't load the insights just now. Please try again in a moment." });
    }
};

export const getManagementInsightsController = wrap(async (_req, res) => res.json({ success: true, data: await getManagementInsights() }));
export const getManagementDeepController = wrap(async (_req, res) => res.json({ success: true, data: await getManagementDeep() }));
export const getRecipientsController = wrap(async (_req, res) => res.json({ success: true, data: await listReminderRecipients() }));
export const getDepartmentDetailController = wrap(async (req, res) => res.json({ success: true, data: await getDepartmentDetail(String(req.params.name)) }));
export const getEmployeeDetailController = wrap(async (req, res) => {
    const data = await getEmployeeDetail(String(req.params.empNo));
    if (!data) return res.status(404).json({ success: false, message: "Employee not found." });
    return res.json({ success: true, data });
});

/** A reminder from senior management to HR or a department head about something they saw. */
export const sendNudgeController = wrap(async (req, res) => {
    const { toEmpno, message, subject } = (req.body ?? {}) as { toEmpno?: string; message?: string; subject?: string };
    if (!toEmpno || !message?.trim()) return res.status(400).json({ success: false, message: "Choose who to remind and write the message." });
    const to = await prisma.employee.findUnique({ where: { EMPNO: toEmpno }, select: { EMPNO: true } });
    if (!to) return res.status(404).json({ success: false, message: "We couldn't find person. It may have been moved or removed." });
    const from = req.user?.employee_id ? await prisma.employee.findUnique({ where: { EMPNO: req.user.employee_id }, select: { name: true } }) : null;
    await NotificationService.send({
        recipientEmployeeId: toEmpno,
        type: "management_reminder",
        title: subject?.trim() ? `Reminder from management: ${subject.trim()}` : "Reminder from management",
        body: `${from?.name ?? "Senior management"}: ${message.trim()}`,
        severity: "warning",
        requiresAction: true,
        dedupeKey: `mgmt-nudge:${toEmpno}:${Date.now()}`,
    });
    await AuditService.logAction({ userId: req.user?.id, action: "Sent management reminder", moduleName: "ManagementInsights", recordId: toEmpno, newValue: { subject, message } });
    return res.json({ success: true, message: "Reminder sent." });
});

/** Senior management moves an open issue forward (in progress / resolved) with a note. */
export const actOnIssueController = wrap(async (req, res) => {
    const { status, remark } = (req.body ?? {}) as { status?: string; remark?: string };
    if (status !== "IN_PROGRESS" && status !== "RESOLVED") return res.status(400).json({ success: false, message: "Choose In progress or Resolved." });
    if (!remark?.trim()) return res.status(400).json({ success: false, message: "Add a note on what was done." });
    await updateGrievanceStatus({ grievanceId: String(req.params.id), status, resolution: remark.trim() });
    await AuditService.logAction({ userId: req.user?.id, action: "Senior management acted on an issue", moduleName: "ManagementInsights", recordId: String(req.params.id), newValue: { status, remark } });
    return res.json({ success: true, message: "Issue updated." });
});

// ---- Performance: reviews are written by department heads; nothing is computed from other data ----
const clamp = (v: unknown) => {
    const x = Math.round(Number(v));
    return x >= 1 && x <= 5 ? x : null;
};
const currentPeriod = () => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 7);

/** The optional parts of a review. A person writes every one; none of them is computed or changes the score. */
const words = (v: unknown) => String(v ?? "").trim().slice(0, 1000) || null;
const reviewExtras = (b: Record<string, unknown>) => ({
    discipline: clamp(b.discipline),
    behaviour: clamp(b.behaviour),
    target: words(b.target),
    targetResult: ["MET", "PARTLY", "NOT_MET"].includes(String(b.targetResult)) ? String(b.targetResult) : null,
    achieved: words(b.achieved),
});
const extrasOf = (r: { discipline: number | null; behaviour: number | null; target: string | null; targetResult: string | null; achieved: string | null }) =>
    ({ discipline: r.discipline, behaviour: r.behaviour, target: r.target, targetResult: r.targetResult, achieved: r.achieved });

export const saveReviewController = wrap(async (req, res) => {
    const reviewer = req.employee?.EMPNO;
    if (!reviewer) return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
    const b = (req.body ?? {}) as Record<string, unknown>;
    const employeeId = String(b.employeeId ?? "");
    const period = /^\d{4}-\d{2}$/.test(String(b.period ?? "")) ? String(b.period) : currentPeriod();
    const [quality, ownership, teamwork, initiative] = ["quality", "ownership", "teamwork", "initiative"].map((k) => clamp(b[k]));
    if (!employeeId || [quality, ownership, teamwork, initiative].some((v) => v === null)) {
        return res.status(400).json({ success: false, message: "Give each of the four ratings from 1 to 5." });
    }
    const team = await resolveVisibleEmpnos(req);
    if (employeeId === reviewer || (team !== null && !team.includes(employeeId))) {
        return res.status(403).json({ success: false, message: "You can review people on your team only." });
    }
    const data = { quality: quality!, ownership: ownership!, teamwork: teamwork!, initiative: initiative!, comment: String(b.comment ?? "").trim() || null, ...reviewExtras(b) };
    const row = await prisma.performanceReview.upsert({
        where: { employeeId_period_reviewerEmpno: { employeeId, period, reviewerEmpno: reviewer } },
        create: { employeeId, period, reviewerEmpno: reviewer, ...data },
        update: data,
    });
    // Senior management is told of every review that is written.
    const [who, writer] = await Promise.all([
        prisma.employee.findUnique({ where: { EMPNO: employeeId }, select: { name: true } }),
        prisma.employee.findUnique({ where: { EMPNO: reviewer }, select: { name: true } }),
    ]);
    const average = ((quality! + ownership! + teamwork! + initiative!) / 4).toFixed(1);
    await askSeniors({ type: "review_submitted", title: `Review written: ${who?.name?.trim() ?? employeeId}`, body: `${writer?.name?.trim() ?? reviewer} reviewed ${who?.name?.trim() ?? employeeId} for ${period}: ${average} / 5.`, entityType: "PerformanceReview", entityId: row.id, key: `review:${row.id}:${row.updatedAt.getTime()}` }, reviewer).catch(() => undefined);
    return res.json({ success: true, data: row });
});

/** Every review written about one person, newest first, so a new review can be written with the earlier ones in view. */
export const reviewHistoryController = wrap(async (req, res) => {
    const empNo = String(req.params.empNo);
    if (getAccessTier(req) !== "SENIOR") {
        const team = await resolveVisibleEmpnos(req);
        if (team !== null && !team.includes(empNo)) return res.status(403).json({ success: false, message: "This person is not on your team." });
    }
    const rows = await prisma.performanceReview.findMany({ where: { employeeId: empNo }, orderBy: { updatedAt: "desc" }, take: 60 });
    const names = new Map((await prisma.employee.findMany({ where: { EMPNO: { in: [...new Set(rows.map((r) => r.reviewerEmpno))] } }, select: { EMPNO: true, name: true } })).map((e) => [e.EMPNO, e.name.trim()]));
    return res.json({ success: true, data: rows.map((r) => ({ id: r.id, period: r.period, quality: r.quality, ownership: r.ownership, teamwork: r.teamwork, initiative: r.initiative, ...extrasOf(r), comment: r.comment, writtenOn: r.updatedAt, reviewer: names.get(r.reviewerEmpno) ?? r.reviewerEmpno })) });
});

/** Senior management: every review written about anyone, grouped by person on the screen. */
export const allReviewsController = wrap(async (_req, res) => {
    const rows = await prisma.performanceReview.findMany({ orderBy: { updatedAt: "desc" }, take: 1000 });
    const people = new Map((await prisma.employee.findMany({ where: { EMPNO: { in: [...new Set(rows.flatMap((r) => [r.employeeId, r.reviewerEmpno]))] } }, select: { EMPNO: true, name: true, designation: true, department: true } })).map((e) => [e.EMPNO, e]));
    return res.json({ success: true, data: rows.map((r) => ({ id: r.id, empNo: r.employeeId, name: people.get(r.employeeId)?.name?.trim() ?? r.employeeId, department: people.get(r.employeeId)?.department ?? null, designation: people.get(r.employeeId)?.designation ?? null, period: r.period, quality: r.quality, ownership: r.ownership, teamwork: r.teamwork, initiative: r.initiative, ...extrasOf(r), comment: r.comment, writtenOn: r.updatedAt, reviewer: people.get(r.reviewerEmpno)?.name?.trim() ?? r.reviewerEmpno })) });
});

export const teamReviewsController = wrap(async (req, res) => {
    const reviewer = req.employee?.EMPNO ?? "";
    const period = /^\d{4}-\d{2}$/.test(String(req.query.period ?? "")) ? String(req.query.period) : currentPeriod();
    const team = await resolveVisibleEmpnos(req);
    if (team !== null && team.length === 0) return res.json({ success: true, period, data: [] });
    const people = await prisma.employee.findMany({
        where: {
            status: { not: "EXITED" },
            employmentType: { not: "CONTRACTOR_LABOR" },
            ...(team ? { EMPNO: { in: team } } : {}),
            NOT: { EMPNO: reviewer },
        },
        select: { EMPNO: true, name: true, designation: true, department: true },
        orderBy: { name: "asc" },
    });
    const mine = await prisma.performanceReview.findMany({ where: { period, employeeId: { in: people.map((p) => p.EMPNO) }, reviewerEmpno: reviewer } });
    const scores = await computePerformance(period, people.map((p) => p.EMPNO));
    return res.json({ success: true, period, formula: SCORE_FORMULA, data: people.map((p) => ({ ...p, review: mine.find((r) => r.employeeId === p.EMPNO) ?? null, computed: scores.find((s) => s.empNo === p.EMPNO) ?? null })) });
});

export const requireHrOrManager = (req: HrmsRequest, res: Response, next: NextFunction) => {
    if (isHrDepartmentUser(req) || getAccessTier(req) === "MANAGER") return next();
    return res.status(403).json({ success: false, message: "Department heads and HR only." });
};

// ---- Computed performance score (formula in services/performanceScore.service.ts) ----
export const performanceScoresController = wrap(async (req, res) => {
    const period = /^\d{4}-\d{2}$/.test(String(req.query.period ?? "")) ? String(req.query.period) : currentPeriod();
    const rows = await computePerformance(period);
    return res.json({ success: true, period, formula: SCORE_FORMULA, data: rows.sort((a, b) => (a.score ?? 999) - (b.score ?? 999)) });
});

/** A person's own score and exactly how it was worked out. */
export const myPerformanceController = wrap(async (req, res) => {
    const me = req.employee?.EMPNO;
    if (!me) return res.json({ success: true, period: currentPeriod(), formula: SCORE_FORMULA, data: null });
    const period = currentPeriod();
    const [row] = await computePerformance(period, [me]);
    return res.json({ success: true, period, formula: SCORE_FORMULA, data: row ?? null });
});

// GET /insights/policy-changes : every Policy Configuration change, newest first. Senior management only.
export const policyChangesController = async (_req: any, res: any) => {
    const rows = await prisma.policyChangeLog.findMany({ orderBy: { changedAt: "desc" }, take: 400 });
    const batches = new Map<string, { batchId: string; changedAt: Date; changedBy: string | null; changes: { key: string; label: string | null; previous: unknown; next: unknown }[] }>();
    for (const r of rows) {
        const b = batches.get(r.batchId) ?? { batchId: r.batchId, changedAt: r.changedAt, changedBy: r.changedByName, changes: [] };
        b.changes.push({ key: r.key, label: r.label, previous: r.previousValue, next: r.newValue });
        batches.set(r.batchId, b);
    }
    return res.json({ success: true, batches: [...batches.values()].slice(0, 60) });
};
