import { askSeniors, inform, isDirectorEmpno, SeniorOnlyError } from "../services/seniorOnly.service";
import { registerQuickDecider } from "../services/notificationActions";
import { usersHolding } from "../utils/areaAccess";
import { Response } from "express";
import prisma from "../prisma/client";
import { HrmsRequest, isHrDepartmentUser } from "../middleware/rbac";
import { NotificationService } from "../services/notification.service";
import { issueLetter, LETTER_SERIES } from "../services/letterNumber.service";
import { renderCertificate } from "../services/certificatePdf.service";
import { sendTrainingReminders } from "../jobs/hrFollowUp.job";

/**
 * Training. HR runs it: skills, the training calendar, who is assigned (people, a department or everyone), attendance,
 * results, certificates, external training links with cost, and feedback. Employees see only their own trainings and certificates.
 */

const me = (req: HrmsRequest) => req.user?.employee_id ?? req.user?.empno ?? "";
const hrOnly = (req: HrmsRequest, res: Response): boolean => {
    if (isHrDepartmentUser(req)) return true;
    res.status(403).json({ success: false, message: "Only HR can manage training." });
    return false;
};
const text = (v: unknown, max = 1000) => { const t = String(v ?? "").trim().slice(0, max); return t || null; };
const int = (v: unknown) => { const n = Math.round(Number(String(v ?? "").replace(/[^\d.]/g, ""))); return Number.isFinite(n) && n >= 0 ? n : null; };
const dateKey = (v: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? "")) ? String(v) : null);
const KINDS = ["INTERNAL", "EXTERNAL"];
const STATUSES = ["PLANNED", "ONGOING", "COMPLETED", "CANCELLED"];
const planYearOf = (d: string | null) => { if (!d) return null; const y = Number(d.slice(0, 4)), m = Number(d.slice(5, 7)); const s = m >= 4 ? y : y - 1; return `${s}-${String((s + 1) % 100).padStart(2, "0")}`; };

// ── Skills (HR edits the list: add, rename, delete) ─────────────────────────────

export const listSkills = async (req: HrmsRequest, res: Response) => {
    if (!hrOnly(req, res)) return;
    return res.json({ success: true, data: await prisma.hrSkill.findMany({ orderBy: [{ category: "asc" }, { name: "asc" }] }) });
};
export const createSkill = async (req: HrmsRequest, res: Response) => {
    if (!hrOnly(req, res)) return;
    const name = text(req.body?.name, 120);
    if (!name) return res.status(400).json({ success: false, message: "Write the skill name." });
    const dup = await prisma.hrSkill.findFirst({ where: { name: { equals: name, mode: "insensitive" } } });
    if (dup) return res.json({ success: true, skill: dup, existed: true });
    return res.status(201).json({ success: true, skill: await prisma.hrSkill.create({ data: { name, category: text(req.body?.category, 60), createdBy: me(req) } }) });
};
export const updateSkill = async (req: HrmsRequest, res: Response) => {
    if (!hrOnly(req, res)) return;
    const name = text(req.body?.name, 120);
    if (!name) return res.status(400).json({ success: false, message: "Write the skill name." });
    return res.json({ success: true, skill: await prisma.hrSkill.update({ where: { id: String(req.params.id) }, data: { name, category: text(req.body?.category, 60) } }) });
};
export const deleteSkill = async (req: HrmsRequest, res: Response) => {
    if (!hrOnly(req, res)) return;
    const id = String(req.params.id);
    await prisma.employeeSkill.deleteMany({ where: { skillId: id } });
    await prisma.employeeSkillRating.deleteMany({ where: { skillId: id } });
    await prisma.hrSkill.delete({ where: { id } }).catch(() => undefined);
    return res.json({ success: true });
};

// ── Trainings ───────────────────────────────────────────────────────────────────

const trainingData = (b: any) => {
    const kind = KINDS.includes(String(b.kind).toUpperCase()) ? String(b.kind).toUpperCase() : "INTERNAL";
    const startDate = dateKey(b.startDate);
    return {
        title: text(b.title, 200) as string, kind, description: text(b.description, 3000), trainer: text(b.trainer, 150), vendor: kind === "EXTERNAL" ? text(b.vendor, 150) : null,
        link: kind === "EXTERNAL" ? text(b.link, 500) : null, venue: text(b.venue, 150), cost: kind === "EXTERNAL" ? int(b.cost) : null, costNote: text(b.costNote, 300),
        startDate, endDate: dateKey(b.endDate), durationHours: Number.isFinite(Number(b.durationHours)) && Number(b.durationHours) > 0 ? Number(b.durationHours) : null,
        skillIds: Array.isArray(b.skillIds) ? b.skillIds.map(String).slice(0, 30) : [], planYear: planYearOf(startDate),
    };
};

export const listTrainings = async (req: HrmsRequest, res: Response) => {
    if (!hrOnly(req, res)) return;
    const rows = await prisma.training.findMany({ orderBy: [{ startDate: "desc" }, { createdAt: "desc" }], include: { assignments: { select: { status: true } } }, take: 500 });
    return res.json({ success: true, data: rows.map((t) => ({ ...t, assigned: t.assignments.length, completed: t.assignments.filter((a) => a.status === "COMPLETED").length, assignments: undefined })) });
};

export const createTraining = async (req: HrmsRequest, res: Response) => {
    if (!hrOnly(req, res)) return;
    const d = trainingData(req.body ?? {});
    if (!d.title) return res.status(400).json({ success: false, message: "Write the training title." });
    if (d.kind === "EXTERNAL" && !d.vendor) return res.status(400).json({ success: false, message: "Write the vendor or institute for an external training." });
    return res.status(201).json({ success: true, training: await prisma.training.create({ data: { ...d, createdBy: me(req) } }) });
};

export const updateTraining = async (req: HrmsRequest, res: Response) => {
    if (!hrOnly(req, res)) return;
    const b = req.body ?? {};
    const d = trainingData(b);
    const status = STATUSES.includes(String(b.status).toUpperCase()) ? String(b.status).toUpperCase() : undefined;
    if (!d.title) return res.status(400).json({ success: false, message: "Write the training title." });
    return res.json({ success: true, training: await prisma.training.update({ where: { id: String(req.params.id) }, data: { ...d, ...(status ? { status } : {}) } }) });
};

export const getTraining = async (req: HrmsRequest, res: Response) => {
    if (!hrOnly(req, res)) return;
    const t = await prisma.training.findUnique({ where: { id: String(req.params.id) }, include: { assignments: { orderBy: { assignedAt: "asc" } } } });
    if (!t) return res.status(404).json({ success: false, message: "We couldn't find training. It may have been moved or removed." });
    const names = new Map((await prisma.employee.findMany({ where: { EMPNO: { in: t.assignments.map((a) => a.employeeId) } }, select: { EMPNO: true, name: true, department: true } })).map((e) => [e.EMPNO, e]));
    return res.json({ success: true, training: { ...t, assignments: t.assignments.map((a) => ({ ...a, name: names.get(a.employeeId)?.name?.trim() ?? a.employeeId, department: names.get(a.employeeId)?.department ?? null })) } });
};

/** POST /api/training/trainings/:id/assign  { scope: "PEOPLE" | "DEPARTMENT" | "ALL", employeeIds?, department? } */
export const assignTraining = async (req: HrmsRequest, res: Response) => {
    if (!hrOnly(req, res)) return;
    const t = await prisma.training.findUnique({ where: { id: String(req.params.id) } });
    if (!t || t.status === "CANCELLED") return res.status(400).json({ success: false, message: "This training cannot take new people." });
    const scope = String(req.body?.scope ?? "").toUpperCase();
    const active = { deletedAt: null, exitDate: null, contractorId: null } as const;
    let ids: string[] = [];
    if (scope === "PEOPLE") {
        const given = Array.isArray(req.body?.employeeIds) ? req.body.employeeIds.map(String) : [];
        ids = (await prisma.employee.findMany({ where: { EMPNO: { in: given }, deletedAt: null }, select: { EMPNO: true } })).map((e) => e.EMPNO);
    } else if (scope === "DEPARTMENT") {
        const dep = text(req.body?.department, 100);
        if (!dep) return res.status(400).json({ success: false, message: "Choose the department." });
        ids = (await prisma.employee.findMany({ where: { ...active, department: { equals: dep, mode: "insensitive" } }, select: { EMPNO: true } })).map((e) => e.EMPNO);
    } else if (scope === "ALL") {
        // everyone in the company, department heads included
        ids = (await prisma.employee.findMany({ where: active, select: { EMPNO: true } })).map((e) => e.EMPNO);
    } else return res.status(400).json({ success: false, message: "Choose people, a department or everyone." });
    if (ids.length === 0) return res.status(400).json({ success: false, message: "No one matched." });
    const have = new Set((await prisma.trainingAssignment.findMany({ where: { trainingId: t.id, employeeId: { in: ids } }, select: { employeeId: true } })).map((a) => a.employeeId));
    const fresh = ids.filter((i) => !have.has(i));
    if (fresh.length) await prisma.trainingAssignment.createMany({ data: fresh.map((employeeId) => ({ trainingId: t.id, employeeId, assignedBy: me(req), ...planFields(req.body ?? {}) })) });
    for (const id of fresh) {
        await NotificationService.send({
            recipientEmployeeId: id, type: "training_assigned", title: `Training assigned: ${t.title}`,
            body: `${t.kind === "EXTERNAL" ? "External training" : "Training"}${t.startDate ? ` on ${t.startDate}` : ""}.${t.link ? " Open My Trainings for the link." : ""}`,
            relatedEntityType: "Training", relatedEntityId: t.id, dedupeKey: `training:${t.id}:${id}`,
        }).catch(() => undefined);
    }
    return res.json({ success: true, added: fresh.length, alreadyAssigned: ids.length - fresh.length });
};

/** PATCH /api/training/assignments/:id  { status?, score?, priority?, dueDate?, topics?, appliedRating?, effectivenessNote? } - HR keeps the plan, the results and the later effectiveness review. */
export const updateAssignment = async (req: HrmsRequest, res: Response) => {
    if (!hrOnly(req, res)) return;
    const a = await prisma.trainingAssignment.findUnique({ where: { id: String(req.params.id) } });
    if (!a) return res.status(404).json({ success: false, message: "Not found." });
    const b = req.body ?? {};
    const status = ["ASSIGNED", "ATTENDED", "COMPLETED", "NO_SHOW"].includes(String(b.status)) ? String(b.status) : undefined;
    const reviewed = "appliedRating" in b || "effectivenessNote" in b;
    const applied = Math.round(Number(b.appliedRating));
    const row = await prisma.trainingAssignment.update({
        where: { id: a.id },
        data: {
            ...(status ? { status, completedAt: status === "COMPLETED" ? new Date() : status === "ASSIGNED" ? null : undefined } : {}),
            ...("score" in b ? { score: Number.isFinite(Number(b.score)) && b.score !== "" ? Number(b.score) : null } : {}),
            ...planFields(b),
            ...("appliedRating" in b ? { appliedRating: applied >= 1 && applied <= 5 ? applied : null } : {}),
            ...("effectivenessNote" in b ? { effectivenessNote: text(b.effectivenessNote, 1000) } : {}),
            ...(reviewed ? { effectivenessBy: me(req), effectivenessAt: new Date() } : {}),
        },
    });
    return res.json({ success: true, assignment: row });
};

/** Priority, target date and topics of one person's plan; only what was sent. */
const planFields = (b: Record<string, unknown>) => ({
    ...(["HIGH", "MEDIUM", "LOW"].includes(String(b.priority)) ? { priority: String(b.priority) } : {}),
    ...("dueDate" in b ? { dueDate: /^\d{4}-\d{2}-\d{2}$/.test(String(b.dueDate)) ? String(b.dueDate) : null } : {}),
    ...("topics" in b ? { topics: text(b.topics, 500) } : {}),
});

/** POST /api/training/assignments/:id/certificate - numbers and issues the certificate for a completed training. */
export const issueCertificate = async (req: HrmsRequest, res: Response) => {
    if (!hrOnly(req, res)) return;
    const a = await prisma.trainingAssignment.findUnique({ where: { id: String(req.params.id) }, include: { training: true } });
    if (!a || a.status !== "COMPLETED") return res.status(400).json({ success: false, message: "Mark the training as completed first." });
    if (a.certificateNo) return res.json({ success: true, certificateNo: a.certificateNo });
    const emp = await prisma.employee.findUnique({ where: { EMPNO: a.employeeId }, select: { name: true } });
    const l = await issueLetter({ series: LETTER_SERIES.CERTIFICATE, subjectName: emp?.name?.trim() ?? a.employeeId, employeeId: a.employeeId, issuedBy: me(req), details: { trainingId: a.trainingId, title: a.training.title } });
    await prisma.trainingAssignment.update({ where: { id: a.id }, data: { certificateNo: l.letterNo } });
    await NotificationService.send({ recipientEmployeeId: a.employeeId, type: "training_certificate", title: `Certificate issued: ${a.training.title}`, body: "You can download it from My Trainings.", relatedEntityType: "Training", relatedEntityId: a.trainingId, dedupeKey: `cert:${a.id}` }).catch(() => undefined);
    return res.json({ success: true, certificateNo: l.letterNo });
};

/** GET /api/training/assignments/:id/certificate - HR, or the person it was issued to. */
export const certificatePdf = async (req: HrmsRequest, res: Response) => {
    const a = await prisma.trainingAssignment.findUnique({ where: { id: String(req.params.id) }, include: { training: true } });
    if (!a || !a.certificateNo) return res.status(404).json({ success: false, message: "No certificate." });
    if (!isHrDepartmentUser(req) && a.employeeId !== me(req)) return res.status(403).json({ success: false, message: "Not allowed." });
    const emp = await prisma.employee.findUnique({ where: { EMPNO: a.employeeId }, select: { name: true } });
    const pdf = await renderCertificate({ name: emp?.name?.trim() ?? a.employeeId, training: a.training.title, certificateNo: a.certificateNo, date: a.completedAt ?? new Date(), hours: a.training.durationHours, trainer: a.training.trainer ?? a.training.vendor });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="Certificate_${a.certificateNo.replace(/[^A-Za-z0-9]+/g, "_")}.pdf"`);
    return res.send(pdf);
};

/** POST /api/training/remind - HR reminds everyone with a training that is coming up or still pending. */
export const sendReminders = async (req: HrmsRequest, res: Response) => {
    if (!hrOnly(req, res)) return;
    const r = await sendTrainingReminders();
    return res.json({ success: true, sent: r.people, toHr: r.hr });
};

// ── Skills and gaps ─────────────────────────────────────────────────────────────

/** PUT /api/training/employee-skills  { employeeId, skillId, requiredLevel, currentLevel } (levels 0 to 5) */
export const rateSkill = async (req: HrmsRequest, res: Response) => {
    if (!hrOnly(req, res)) return;
    const b = req.body ?? {};
    const lv = (v: unknown) => Math.max(0, Math.min(5, Math.round(Number(v) || 0)));
    const employeeId = String(b.employeeId ?? ""), skillId = String(b.skillId ?? "");
    if (!employeeId || !skillId) return res.status(400).json({ success: false, message: "Choose the person and the skill." });
    const row = await prisma.employeeSkill.upsert({
        where: { organizationId_employeeId_skillId: { organizationId: "default-org", employeeId, skillId } },
        update: { requiredLevel: lv(b.requiredLevel), currentLevel: lv(b.currentLevel), ratedBy: me(req) },
        create: { employeeId, skillId, requiredLevel: lv(b.requiredLevel), currentLevel: lv(b.currentLevel), ratedBy: me(req) },
    });
    await prisma.employeeSkillRating.create({ data: { employeeId, skillId, requiredLevel: row.requiredLevel, currentLevel: row.currentLevel, ratedBy: me(req) } });
    return res.json({ success: true, rating: row });
};

/** GET /api/training/gaps - every person and skill where the current level is below the required one, with trainings that cover the skill. */
export const listGaps = async (req: HrmsRequest, res: Response) => {
    if (!hrOnly(req, res)) return;
    const rows = await prisma.employeeSkill.findMany({ where: { requiredLevel: { gt: 0 } } });
    const gaps = rows.filter((r) => r.currentLevel < r.requiredLevel);
    const skills = new Map((await prisma.hrSkill.findMany()).map((s) => [s.id, s]));
    const emps = new Map((await prisma.employee.findMany({ where: { EMPNO: { in: [...new Set(gaps.map((g) => g.employeeId))] } }, select: { EMPNO: true, name: true, department: true, designation: true } })).map((e) => [e.EMPNO, e]));
    const trainings = await prisma.training.findMany({ where: { status: { in: ["PLANNED", "ONGOING"] } }, select: { id: true, title: true, skillIds: true, startDate: true } });
    const assigned = await prisma.trainingAssignment.findMany({ where: { employeeId: { in: [...emps.keys()] } }, select: { employeeId: true, trainingId: true } });
    const has = new Set(assigned.map((a) => `${a.employeeId}|${a.trainingId}`));
    return res.json({
        success: true,
        data: gaps.map((g) => ({
            employeeId: g.employeeId, name: emps.get(g.employeeId)?.name?.trim() ?? g.employeeId, department: emps.get(g.employeeId)?.department ?? null,
            skillId: g.skillId, skill: skills.get(g.skillId)?.name ?? "", requiredLevel: g.requiredLevel, currentLevel: g.currentLevel, gap: g.requiredLevel - g.currentLevel,
            suggested: trainings.filter((t) => t.skillIds.includes(g.skillId)).map((t) => ({ id: t.id, title: t.title, startDate: t.startDate, alreadyAssigned: has.has(`${g.employeeId}|${t.id}`) })),
        })).sort((a, b) => b.gap - a.gap),
    });
};

/** GET /api/training/skills-of/:empNo - one person's skill ratings (HR). */
export const skillsOf = async (req: HrmsRequest, res: Response) => {
    if (!hrOnly(req, res)) return;
    const rows = await prisma.employeeSkill.findMany({ where: { employeeId: String(req.params.empNo) } });
    return res.json({ success: true, data: rows });
};

// ── The employee's own view ─────────────────────────────────────────────────────

export const myTrainings = async (req: HrmsRequest, res: Response) => {
    const empno = me(req);
    if (!empno) return res.json({ success: true, data: [] });
    // A training a head has only asked for (or HR declined) is not yet the employee's training.
    const rows = await prisma.trainingAssignment.findMany({ where: { employeeId: empno, training: { status: { notIn: ["REQUESTED", "DECLINED"] } } }, include: { training: true }, orderBy: { assignedAt: "desc" } });
    return res.json({
        success: true,
        data: rows.map((a) => ({
            id: a.id, status: a.status, completedAt: a.completedAt, score: a.score, certificateNo: a.certificateNo, feedbackRating: a.feedbackRating, feedbackComment: a.feedbackComment, priority: a.priority, dueDate: a.dueDate, topics: a.topics,
            training: { id: a.training.id, title: a.training.title, kind: a.training.kind, description: a.training.description, trainer: a.training.trainer, vendor: a.training.vendor, link: a.training.link, venue: a.training.venue, startDate: a.training.startDate, endDate: a.training.endDate, durationHours: a.training.durationHours },
        })),
    });
};

/** POST /api/training/mine/:id/feedback  { rating 1-5, comment? } */
export const giveFeedback = async (req: HrmsRequest, res: Response) => {
    const a = await prisma.trainingAssignment.findUnique({ where: { id: String(req.params.id) } });
    if (!a || a.employeeId !== me(req)) return res.status(404).json({ success: false, message: "Not found." });
    const rating = Math.round(Number(req.body?.rating));
    if (!(rating >= 1 && rating <= 5)) return res.status(400).json({ success: false, message: "Give a rating from 1 to 5." });
    await prisma.trainingAssignment.update({ where: { id: a.id }, data: { feedbackRating: rating, feedbackComment: text(req.body?.comment, 1000) } });
    return res.json({ success: true });
};

// ── The training calendar (everyone) and requests from department heads ─────────

export const trainingCalendar = async (req: HrmsRequest, res: Response) => {
    const month = String(req.query.month ?? "");
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return res.status(400).json({ success: false, message: "Choose a month." });
    const rows = await prisma.training.findMany({
        where: { status: { in: ["PLANNED", "ONGOING", "COMPLETED"] }, startDate: { not: null, lte: `${month}-31` } },
        select: { id: true, title: true, startDate: true, endDate: true, venue: true, trainer: true, status: true },
        orderBy: { startDate: "asc" },
    });
    return res.json({ success: true, data: rows.filter((t) => (t.endDate ?? t.startDate!) >= `${month}-01`) });
};

const HEAD_ROLES = ["TEAM_LEADER", "SENIOR_MANAGER", "MANAGEMENT"];
/** The people a department head may put forward: active colleagues in the same department, and anyone reporting to them. */
async function teamOf(empno: string) {
    const self = await prisma.employee.findUnique({ where: { EMPNO: empno }, select: { department: true } });
    return prisma.employee.findMany({
        where: { status: "ACTIVE", deletedAt: null, EMPNO: { not: empno }, OR: [{ reportingManagerId: empno }, ...(self?.department ? [{ department: self.department }] : [])] },
        select: { EMPNO: true, name: true },
        orderBy: { name: "asc" },
    });
}

export const myTrainingRequests = async (req: HrmsRequest, res: Response) => {
    const empno = me(req);
    if (!empno || !HEAD_ROLES.includes(String(req.user?.role))) return res.json({ success: true, allowed: false, people: [], requests: [] });
    const mine = await prisma.training.findMany({ where: { createdBy: empno }, include: { assignments: { select: { id: true } } }, orderBy: { createdAt: "desc" }, take: 50 });
    return res.json({ success: true, allowed: true, people: await teamOf(empno), requests: mine.map((t) => ({ id: t.id, title: t.title, startDate: t.startDate, status: t.status, people: t.assignments.length })) });
};

export const requestTraining = async (req: HrmsRequest, res: Response) => {
    const empno = me(req);
    if (!empno || !HEAD_ROLES.includes(String(req.user?.role))) return res.status(403).json({ success: false, message: "Request training is done by a department head. Please ask them if you need a hand." });
    const title = text(req.body?.title, 200);
    if (!title) return res.status(400).json({ success: false, message: "Write the training that is needed." });
    const team = new Set((await teamOf(empno)).map((p) => p.EMPNO));
    const ids = Array.from(new Set(Array.isArray(req.body?.employeeIds) ? req.body.employeeIds.map(String) : [])).filter((i) => team.has(i as string)) as string[];
    if (!ids.length) return res.status(400).json({ success: false, message: "Choose who should attend, from your own team." });
    const startDate = dateKey(req.body?.startDate);
    const t = await prisma.training.create({
        data: { title, description: text(req.body?.description, 3000), startDate, planYear: planYearOf(startDate), status: "REQUESTED", createdBy: empno, skillIds: [], assignments: { create: ids.map((employeeId) => ({ employeeId, assignedBy: empno })) } },
    });
    const head = await prisma.employee.findUnique({ where: { EMPNO: empno }, select: { name: true } });
    const note = { title: `Training requested by ${head?.name?.trim() ?? empno}`, body: `${title}, for ${ids.length} ${ids.length === 1 ? "person" : "people"}.`, entityType: "Training", entityId: t.id };
    await askSeniors({ ...note, type: "training_senior", key: `training-request:${t.id}` }, empno);
    await inform("training", { ...note, type: "training_requested", key: `training-request-hr:${t.id}` }, [empno]);
    return res.status(201).json({ success: true, training: t });
};

/** A head's request: senior management accepts or declines it, and HR is told. */
async function settleTrainingRequest(id: string, approve: boolean, by: string): Promise<string | null> {
    if (!(await isDirectorEmpno(by))) return new SeniorOnlyError().message;
    const t = await prisma.training.findUnique({ where: { id }, include: { assignments: { select: { employeeId: true } } } });
    if (!t || t.status !== "REQUESTED") return "This request has already been decided.";
    await prisma.training.update({ where: { id: t.id }, data: { status: approve ? "PLANNED" : "DECLINED" } });
    const tell = (id: string, title: string) => NotificationService.send({
        recipientEmployeeId: id, type: approve ? "training_assigned" : "training_declined", title,
        body: t.title, relatedEntityType: "Training", relatedEntityId: t.id, dedupeKey: `training-decided:${t.id}:${id}`,
    }).catch(() => undefined);
    if (t.createdBy) await tell(t.createdBy, approve ? "Your training request was accepted" : "Your training request was declined");
    if (approve) for (const a of t.assignments) await tell(a.employeeId, `Training assigned: ${t.title}`);
    await inform("training", { title: `Training request ${approve ? "accepted" : "declined"} by senior management`, body: t.title, entityType: "Training", entityId: t.id, key: `training-done:${t.id}` });
    return null;
}

export const decideTrainingRequest = async (req: HrmsRequest, res: Response) => {
    const problem = await settleTrainingRequest(String(req.params.id), req.body?.approve === true, me(req));
    return problem ? res.status(403).json({ success: false, message: problem }) : res.json({ success: true });
};

registerQuickDecider("training_senior", async (id, ctx) => {
    const problem = await settleTrainingRequest(id, ctx.decision === "APPROVED", ctx.empno);
    if (problem) throw new Error(problem);
});

/** GET /api/training/plan/:empNo - one person's training plan, to read or print. The person themself, or HR. */
export const trainingPlan = async (req: HrmsRequest, res: Response) => {
    const empNo = String(req.params.empNo);
    if (empNo !== me(req) && !hrOnly(req, res)) return;
    const who = await prisma.employee.findUnique({ where: { EMPNO: empNo }, select: { EMPNO: true, name: true, department: true, designation: true } });
    if (!who) return res.status(404).json({ success: false, message: "Not found." });
    const rows = await prisma.trainingAssignment.findMany({ where: { employeeId: empNo, training: { status: { notIn: ["REQUESTED", "DECLINED", "CANCELLED"] } } }, include: { training: true }, orderBy: [{ dueDate: "asc" }, { assignedAt: "asc" }] });
    return res.json({
        success: true,
        employee: { ...who, name: who.name.trim() },
        rows: rows.map((a) => ({ id: a.id, title: a.training.title, topics: a.topics, priority: a.priority, startDate: a.training.startDate, dueDate: a.dueDate, trainer: a.training.trainer ?? a.training.vendor, hours: a.training.durationHours, status: a.status })),
    });
};
