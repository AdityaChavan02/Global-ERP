import { Response } from "express";
import prisma from "../prisma/client";
import { HrmsRequest } from "../middleware/rbac";
import { NotificationService } from "../services/notification.service";
import { hrWho, HrWho, sameDept, txt } from "../utils/hrAccess";
import { usersHolding } from "../utils/areaAccess";

/**
 * Yearly appraisal.
 *   HR opens a cycle for the financial year; every active employee gets an appraisal.
 *   1 SELF      the employee writes their accomplishments
 *   2 HOD       the department head rates 1-5, notes strengths, improvements and an improvement plan
 *   3 HR        HR rates 1-5
 *   4 FINANCE   finance rates 1-5
 *   5 DIRECTOR  the director sees all ratings with a compliance summary and makes the final decision
 * The employee sees their final result only after the director decides. Ratings given along the way stay with the reviewers.
 */

const ORDER = ["SELF", "HOD", "HR", "FINANCE", "DIRECTOR", "CLOSED"];
const rating = (v: unknown) => { const n = Math.round(Number(v)); return n >= 1 && n <= 5 ? n : null; };
const fyOf = (d = new Date()) => { const y = d.getFullYear(), m = d.getMonth() + 1; const s = m >= 4 ? y : y - 1; return `${s}-${String((s + 1) % 100).padStart(2, "0")}`; };
const fyRange = (fy: string) => { const s = Number(fy.slice(0, 4)); return { from: new Date(s, 3, 1), to: new Date(s + 1, 2, 31, 23, 59, 59) }; };

/** Everything the director should weigh: attendance, leave, training, uniform compliance for the year. */
async function complianceSnapshot(employeeId: string, fy: string) {
    const { from, to } = fyRange(fy);
    const fromKey = from.toISOString().slice(0, 10), toKey = to.toISOString().slice(0, 10);
    const [recs, leaves, trainings, logs] = await Promise.all([
        prisma.attendanceRecord.findMany({ where: { employeeId, date: { gte: from, lte: to } }, select: { isLate: true, penalty: true } }),
        prisma.leaveApplication.findMany({ where: { employeeId, status: "APPROVED", startDate: { gte: from, lte: to } }, select: { startDate: true, endDate: true, halfDay: true } }),
        prisma.trainingAssignment.findMany({ where: { employeeId }, select: { status: true } }),
        prisma.complianceLog.count({ where: { employeeId, logDate: { gte: fromKey, lte: toKey } } }),
    ]);
    const leaveDays = leaves.reduce((a, l) => a + (l.halfDay ? 0.5 : Math.round((l.endDate.getTime() - l.startDate.getTime()) / 86400000) + 1), 0);
    return {
        daysPresent: recs.length, lateDays: recs.filter((r) => r.isLate).length, halfDayCuts: recs.filter((r) => r.penalty === "HALF_DAY").length, fullDayCuts: recs.filter((r) => r.penalty === "FULL_DAY").length,
        leaveDays, trainingsAssigned: trainings.length, trainingsCompleted: trainings.filter((t) => t.status === "COMPLETED").length, nonComplianceDays: logs,
    };
}

const names = async (ids: string[]) => new Map((await prisma.employee.findMany({ where: { EMPNO: { in: [...new Set(ids)] } }, select: { EMPNO: true, name: true, department: true, designation: true } })).map((e) => [e.EMPNO, e]));

/** What each person may see of an appraisal. */
function shape(a: any, w: HrWho, empDept: string | null) {
    const mine = a.employeeId === w.empno;
    const reviewer = w.isHr || w.isFinance || w.isDirector || (w.isHead && sameDept(w.department, empDept));
    if (reviewer) return a;
    if (mine) {
        const closed = a.status === "CLOSED";
        return { id: a.id, cycleId: a.cycleId, employeeId: a.employeeId, department: a.department, status: a.status, selfText: a.selfText, selfAt: a.selfAt,
            ...(closed ? { strengths: a.strengths, improvements: a.improvements, improvementPlan: a.improvementPlan, directorRating: a.directorRating, directorNote: a.directorNote, directorAt: a.directorAt } : {}) };
    }
    return null;
}

export const listCycles = async (req: HrmsRequest, res: Response) => {
    const w = await hrWho(req);
    const cycles = await prisma.reviewCycle.findMany({ orderBy: { fy: "desc" }, include: { appraisals: { select: { status: true } } } });
    return res.json({ success: true, data: cycles.map((c) => ({ id: c.id, name: c.name, fy: c.fy, status: c.status, total: c.appraisals.length, byStatus: c.appraisals.reduce((m: Record<string, number>, a) => { m[a.status] = (m[a.status] ?? 0) + 1; return m; }, {}) })), canOpen: w.isHr });
};

/** POST /api/appraisals/cycles { name?, fy? } - HR opens the yearly cycle for everyone active. */
export const openCycle = async (req: HrmsRequest, res: Response) => {
    const w = await hrWho(req);
    if (!w.isHr) return res.status(403).json({ success: false, message: "Only HR opens an appraisal cycle." });
    const fy = /^\d{4}-\d{2}$/.test(String(req.body?.fy ?? "")) ? String(req.body.fy) : fyOf();
    if (await prisma.reviewCycle.findFirst({ where: { fy } })) return res.status(409).json({ success: false, message: `The ${fy} cycle already exists.` });
    const cycle = await prisma.reviewCycle.create({ data: { name: txt(req.body?.name, 80) ?? `Annual review ${fy}`, fy, createdBy: w.empno } });
    const emps = await prisma.employee.findMany({ where: { deletedAt: null, exitDate: null, contractorId: null, NOT: { employmentType: "CONTRACTOR_LABOR" } }, select: { EMPNO: true, department: true } });
    await prisma.appraisal.createMany({ data: emps.map((e) => ({ cycleId: cycle.id, employeeId: e.EMPNO, department: e.department })) });
    for (const e of emps) await NotificationService.send({ recipientEmployeeId: e.EMPNO, type: "appraisal_self", title: `Write your self review for ${fy}`, body: "Tell us what you accomplished this year. Open Performance.", relatedEntityType: "Appraisal", relatedEntityId: cycle.id, requiresAction: true, dedupeKey: `appr:${cycle.id}:${e.EMPNO}` }).catch(() => undefined);
    return res.status(201).json({ success: true, cycle, appraisals: emps.length });
};

/** GET /api/appraisals?cycleId= - the appraisals this person may see, with what is waiting on them. */
export const listAppraisals = async (req: HrmsRequest, res: Response) => {
    const w = await hrWho(req);
    const cycleId = String(req.query.cycleId ?? "") || (await prisma.reviewCycle.findFirst({ orderBy: { fy: "desc" } }))?.id;
    if (!cycleId) return res.json({ success: true, data: [], who: w });
    let rows = await prisma.appraisal.findMany({ where: { cycleId }, orderBy: { employeeId: "asc" } });
    const nm = await names(rows.map((r) => r.employeeId));
    const out = rows.map((r) => {
        const e = nm.get(r.employeeId);
        const s = shape(r, w, e?.department ?? r.department);
        if (!s) return null;
        const waitingOnMe = (r.status === "SELF" && r.employeeId === w.empno) || (r.status === "HOD" && w.isHead && sameDept(w.department, e?.department) && r.employeeId !== w.empno)
            || (r.status === "HR" && w.isHr) || (r.status === "FINANCE" && w.isFinance) || (r.status === "DIRECTOR" && w.isDirector);
        return { ...s, name: e?.name?.trim() ?? r.employeeId, designation: e?.designation ?? null, department: e?.department ?? r.department, waitingOnMe };
    }).filter(Boolean);
    return res.json({ success: true, data: out, who: { isHr: w.isHr, isDirector: w.isDirector, isFinance: w.isFinance, isHead: w.isHead, empno: w.empno } });
};

const load = async (req: HrmsRequest, res: Response) => {
    const a = await prisma.appraisal.findUnique({ where: { id: String(req.params.id) } });
    if (!a) { res.status(404).json({ success: false, message: "Not found." }); return null; }
    const cycle = await prisma.reviewCycle.findUnique({ where: { id: a.cycleId } });
    if (cycle?.status === "CLOSED") { res.status(400).json({ success: false, message: "This cycle is closed." }); return null; }
    return a;
};
const advance = async (a: any, to: string, data: Record<string, unknown>) => prisma.appraisal.update({ where: { id: a.id }, data: { ...data, status: to } });
const notifyNext = async (a: any, to: string, empName: string) => {
    const find = async () => {
        if (to === "HOD") { const us = await prisma.user.findMany({ where: { role: { in: ["TEAM_LEADER", "SENIOR_MANAGER"] } }, select: { employee_id: true } }); const ids = us.map((u) => u.employee_id).filter(Boolean) as string[]; return (await prisma.employee.findMany({ where: { EMPNO: { in: ids }, department: { equals: a.department ?? "", mode: "insensitive" }, NOT: { EMPNO: a.employeeId } }, select: { EMPNO: true } })).map((e) => e.EMPNO); }
        if (to === "HR") return (await usersHolding("performance", "edit")).map((u) => u.employee_id).filter(Boolean) as string[];
        if (to === "FINANCE") return [(await (await import("../services/policyConfig.service")).PolicyConfigService.get<string>("payroll.confirmer_empno")) || "EMP006"];
        if (to === "DIRECTOR") return (await prisma.user.findMany({ where: { OR: [{ role: "MANAGEMENT" }, { role: "DIRECTOR" as any }, { is_ceo: true }] }, select: { employee_id: true } })).map((u) => u.employee_id).filter(Boolean) as string[];
        return [];
    };
    for (const id of [...new Set(await find())]) await NotificationService.send({ recipientEmployeeId: id, type: "appraisal_turn", title: `Appraisal to review: ${empName}`, body: "Your rating is needed.", relatedEntityType: "Appraisal", relatedEntityId: a.id, requiresAction: true, dedupeKey: `appr_turn:${a.id}:${to}:${id}` }).catch(() => undefined);
};

/** PUT /api/appraisals/:id/self { text } */
export const submitSelf = async (req: HrmsRequest, res: Response) => {
    const w = await hrWho(req);
    const a = await load(req, res); if (!a) return;
    if (a.employeeId !== w.empno) return res.status(403).json({ success: false, message: "You can write only your own self review." });
    if (a.status !== "SELF") return res.status(400).json({ success: false, message: "Your self review is already submitted." });
    const text = txt(req.body?.text, 4000);
    if (!text || text.length < 20) return res.status(400).json({ success: false, message: "Describe your accomplishments in a few lines." });
    const row = await advance(a, "HOD", { selfText: text, selfAt: new Date() });
    const nm = await names([a.employeeId]);
    await notifyNext(a, "HOD", nm.get(a.employeeId)?.name?.trim() ?? a.employeeId);
    return res.json({ success: true, appraisal: shape(row, w, a.department) });
};

/** POST /api/appraisals/:id/skip-self - HR moves on when someone cannot write a self review. */
export const skipSelf = async (req: HrmsRequest, res: Response) => {
    const w = await hrWho(req);
    if (!w.isHr) return res.status(403).json({ success: false, message: "Only HR can skip a self review." });
    const a = await load(req, res); if (!a) return;
    if (a.status !== "SELF") return res.status(400).json({ success: false, message: "Not waiting for a self review." });
    const row = await advance(a, "HOD", { selfText: "(Skipped by HR)", selfAt: new Date() });
    const nm = await names([a.employeeId]);
    await notifyNext(a, "HOD", nm.get(a.employeeId)?.name?.trim() ?? a.employeeId);
    return res.json({ success: true, appraisal: row });
};

/** PUT /api/appraisals/:id/rate { rating, comment, strengths?, improvements?, improvementPlan? } - the stage's reviewer. */
export const rate = async (req: HrmsRequest, res: Response) => {
    const w = await hrWho(req);
    const a = await load(req, res); if (!a) return;
    const emp = await prisma.employee.findUnique({ where: { EMPNO: a.employeeId }, select: { name: true, department: true } });
    const r = rating(req.body?.rating);
    if (!r) return res.status(400).json({ success: false, message: "Give a rating from 1 to 5." });
    const comment = txt(req.body?.comment, 1500);
    if (!comment) return res.status(400).json({ success: false, message: "Write your comment." });
    const empName = emp?.name?.trim() ?? a.employeeId;
    if (a.status === "HOD") {
        if (!(w.isHead && sameDept(w.department, emp?.department)) || a.employeeId === w.empno) return res.status(403).json({ success: false, message: "Only the department head rates this stage." });
        const row = await advance(a, "HR", { hodRating: r, hodComment: comment, hodBy: w.empno, hodAt: new Date(), strengths: txt(req.body?.strengths, 1500), improvements: txt(req.body?.improvements, 1500), improvementPlan: txt(req.body?.improvementPlan, 2000) });
        await notifyNext(a, "HR", empName);
        return res.json({ success: true, appraisal: row });
    }
    if (a.status === "HR") {
        if (!w.isHr) return res.status(403).json({ success: false, message: "Only HR rates this stage." });
        const row = await advance(a, "FINANCE", { hrRating: r, hrComment: comment, hrBy: w.empno, hrAt: new Date() });
        await notifyNext(a, "FINANCE", empName);
        return res.json({ success: true, appraisal: row });
    }
    if (a.status === "FINANCE") {
        if (!w.isFinance) return res.status(403).json({ success: false, message: "Only finance rates this stage." });
        const cycle = await prisma.reviewCycle.findUnique({ where: { id: a.cycleId } });
        const snapshot = await complianceSnapshot(a.employeeId, cycle!.fy);
        const row = await advance(a, "DIRECTOR", { finRating: r, finComment: comment, finBy: w.empno, finAt: new Date(), snapshot });
        await notifyNext(a, "DIRECTOR", empName);
        return res.json({ success: true, appraisal: row });
    }
    return res.status(400).json({ success: false, message: "It is not waiting for a rating." });
};

/** PUT /api/appraisals/:id/decide { rating, note } - the director's final decision. */
export const decide = async (req: HrmsRequest, res: Response) => {
    const w = await hrWho(req);
    if (!w.isDirector) return res.status(403).json({ success: false, message: "Only the director makes the final decision." });
    const a = await load(req, res); if (!a) return;
    if (a.status !== "DIRECTOR") return res.status(400).json({ success: false, message: "It is not waiting for the director." });
    const r = rating(req.body?.rating);
    if (!r) return res.status(400).json({ success: false, message: "Give the final rating from 1 to 5." });
    const row = await advance(a, "CLOSED", { directorRating: r, directorNote: txt(req.body?.note, 1500), directorBy: w.empno, directorAt: new Date() });
    await NotificationService.send({ recipientEmployeeId: a.employeeId, type: "appraisal_done", title: "Your annual review is complete", body: "Open Performance to see the result.", relatedEntityType: "Appraisal", relatedEntityId: a.id, dedupeKey: `appr_done:${a.id}` }).catch(() => undefined);
    return res.json({ success: true, appraisal: row });
};

/** GET /api/appraisals/history/:empNo - past closed appraisals. HR, finance, director, the person's head, or the person. */
export const history = async (req: HrmsRequest, res: Response) => {
    const w = await hrWho(req);
    const empNo = String(req.params.empNo);
    const emp = await prisma.employee.findUnique({ where: { EMPNO: empNo }, select: { department: true } });
    const rows = await prisma.appraisal.findMany({ where: { employeeId: empNo }, include: { cycle: true }, orderBy: { cycle: { fy: "desc" } } });
    const data = rows.map((r) => ({ fy: r.cycle.fy, ...shape(r, w, emp?.department ?? null) })).filter((r: any) => r.id);
    if (!w.isHr && !w.isFinance && !w.isDirector && w.empno !== empNo && !(w.isHead && sameDept(w.department, emp?.department))) return res.status(403).json({ success: false, message: "Not allowed." });
    return res.json({ success: true, data });
};
