import { Response } from "express";
import prisma from "../prisma/client";
import { HrmsRequest } from "../middleware/rbac";
import { NotificationService } from "../services/notification.service";
import { notManagement } from "../utils/analyticsStaff";
import { hrWho, sameDept, txt, dayKey, addDays, todayKey } from "../utils/hrAccess";

/**
 * Induction checklist. HR keeps a standard list; starting an induction copies it for a new joiner, with a due date for
 * each item and an owner (HR, the department head, or the employee). Owners tick items off; when all are done the induction is complete.
 */

const OWNERS = ["HR", "HOD", "EMPLOYEE", "IT"];

export const listTemplate = async (req: HrmsRequest, res: Response) => {
    const w = await hrWho(req, "induction");
    if (!w.isHr) return res.status(403).json({ success: false, message: "Only HR edits the checklist." });
    return res.json({ success: true, data: await prisma.inductionTemplate.findMany({ orderBy: { sort: "asc" } }) });
};
export const saveTemplateItem = async (req: HrmsRequest, res: Response) => {
    const w = await hrWho(req, "induction");
    if (!w.isHr) return res.status(403).json({ success: false, message: "Only HR edits the checklist." });
    const title = txt(req.body?.title, 200);
    if (!title) return res.status(400).json({ success: false, message: "Write the checklist item." });
    const owner = OWNERS.includes(String(req.body?.owner)) ? String(req.body.owner) : "HR";
    const dueDays = Math.max(0, Math.min(90, Math.floor(Number(req.body?.dueDays) || 1)));
    const data = { title, owner, dueDays };
    if (req.params.id) return res.json({ success: true, item: await prisma.inductionTemplate.update({ where: { id: String(req.params.id) }, data }) });
    const last = await prisma.inductionTemplate.findFirst({ orderBy: { sort: "desc" } });
    return res.status(201).json({ success: true, item: await prisma.inductionTemplate.create({ data: { ...data, sort: (last?.sort ?? 0) + 1 } }) });
};
export const deleteTemplateItem = async (req: HrmsRequest, res: Response) => {
    const w = await hrWho(req, "induction");
    if (!w.isHr) return res.status(403).json({ success: false, message: "Only HR edits the checklist." });
    await prisma.inductionTemplate.delete({ where: { id: String(req.params.id) } }).catch(() => undefined);
    return res.json({ success: true });
};

/** GET /api/induction - HR: everyone's inductions with progress, and new joiners still without one. */
export const listInductions = async (req: HrmsRequest, res: Response) => {
    const w = await hrWho(req, "induction");
    if (!w.canRead && !w.isHead && !w.isDirector) return res.status(403).json({ success: false, message: "Not allowed." });
    const rows = await prisma.induction.findMany({ include: { tasks: true }, orderBy: { createdAt: "desc" }, take: 300 });
    const emps = new Map((await prisma.employee.findMany({ where: { EMPNO: { in: rows.map((r) => r.employeeId) } }, select: { EMPNO: true, name: true, department: true, designation: true } })).map((e) => [e.EMPNO, e]));
    const today = todayKey();
    let data = rows.map((r) => ({
        id: r.id, employeeId: r.employeeId, name: emps.get(r.employeeId)?.name?.trim() ?? r.employeeId, department: emps.get(r.employeeId)?.department ?? null,
        designation: emps.get(r.employeeId)?.designation ?? null, startDate: r.startDate, status: r.status, total: r.tasks.length, done: r.tasks.filter((t) => t.doneAt).length,
        overdue: r.tasks.filter((t) => !t.doneAt && t.dueDate && t.dueDate < today).length,
    }));
    if (!w.canRead && !w.isDirector) data = data.filter((d) => sameDept(d.department, w.department));
    let waiting: { employeeId: string; name: string; department: string | null; joined: string }[] = [];
    if (w.isHr) {
        // Senior management does not go through an induction, so they are never listed as waiting for one.
        const since = new Date(Date.now() - 60 * 86400000);
        const joiners = await prisma.employee.findMany({ where: { deletedAt: null, exitDate: null, contractorId: null, dateOfJoining: { gte: since }, AND: notManagement }, select: { EMPNO: true, name: true, department: true, dateOfJoining: true } });
        const have = new Set(rows.map((r) => r.employeeId));
        waiting = joiners.filter((j) => !have.has(j.EMPNO)).map((j) => ({ employeeId: j.EMPNO, name: j.name.trim(), department: j.department, joined: j.dateOfJoining ? j.dateOfJoining.toISOString().slice(0, 10) : "" }));
    }
    return res.json({ success: true, data, waiting });
};

/** POST /api/induction/start { employeeId, startDate? } */
export const startInduction = async (req: HrmsRequest, res: Response) => {
    const w = await hrWho(req, "induction");
    if (!w.isHr) return res.status(403).json({ success: false, message: "Only HR starts an induction." });
    const empId = String(req.body?.employeeId ?? "");
    const emp = await prisma.employee.findUnique({ where: { EMPNO: empId }, select: { EMPNO: true, name: true, department: true, deletedAt: true } });
    if (!emp || emp.deletedAt) return res.status(404).json({ success: false, message: "Employee not found." });
    if (await prisma.induction.findUnique({ where: { employeeId: empId } })) return res.status(409).json({ success: false, message: "This person already has an induction." });
    const start = dayKey(req.body?.startDate) ?? todayKey();
    const tpl = await prisma.inductionTemplate.findMany({ orderBy: { sort: "asc" } });
    if (tpl.length === 0) return res.status(400).json({ success: false, message: "The checklist is empty. Add items first." });
    const ind = await prisma.induction.create({
        data: { employeeId: empId, startDate: start, startedBy: w.empno, tasks: { create: tpl.map((t, i) => ({ title: t.title, owner: t.owner, dueDate: addDays(start, t.dueDays), sort: i })) } },
        include: { tasks: true },
    });
    await NotificationService.send({ recipientEmployeeId: empId, type: "induction_started", title: "Your induction has started", body: "Open Induction to see what is planned for your first days.", relatedEntityType: "Induction", relatedEntityId: ind.id, dedupeKey: `induction:${ind.id}` }).catch(() => undefined);
    return res.status(201).json({ success: true, induction: ind });
};

/** GET /api/induction/of/:empNo - HR, the person's department head, or the person themselves. */
export const getInduction = async (req: HrmsRequest, res: Response) => {
    const w = await hrWho(req, "induction");
    const empNo = String(req.params.empNo);
    const emp = await prisma.employee.findUnique({ where: { EMPNO: empNo }, select: { name: true, department: true } });
    if (!emp) return res.status(404).json({ success: false, message: "Not found." });
    const allowed = w.canRead || w.isDirector || w.empno === empNo || (w.isHead && sameDept(w.department, emp.department));
    if (!allowed) return res.status(403).json({ success: false, message: "Not allowed." });
    const ind = await prisma.induction.findUnique({ where: { employeeId: empNo }, include: { tasks: { orderBy: { sort: "asc" } } } });
    return res.json({ success: true, name: emp.name.trim(), induction: ind, canTick: { hr: w.isHr, hod: w.isHead && sameDept(w.department, emp.department), employee: w.empno === empNo } });
};

/** PATCH /api/induction/tasks/:id { done, remarks? } - the owner of the item (HR can tick any). */
export const tickTask = async (req: HrmsRequest, res: Response) => {
    const w = await hrWho(req, "induction");
    const t = await prisma.inductionTask.findUnique({ where: { id: String(req.params.id) }, include: { induction: true } });
    if (!t) return res.status(404).json({ success: false, message: "Not found." });
    const emp = await prisma.employee.findUnique({ where: { EMPNO: t.induction.employeeId }, select: { department: true } });
    const mayTick = w.isHr || (t.owner === "HOD" && w.isHead && sameDept(w.department, emp?.department)) || (t.owner === "EMPLOYEE" && w.empno === t.induction.employeeId);
    if (!mayTick) return res.status(403).json({ success: false, message: "This item belongs to someone else." });
    const done = req.body?.done !== false;
    await prisma.inductionTask.update({ where: { id: t.id }, data: { doneAt: done ? new Date() : null, doneBy: done ? w.empno : null, ...("remarks" in (req.body ?? {}) ? { remarks: txt(req.body.remarks, 500) } : {}) } });
    const all = await prisma.inductionTask.findMany({ where: { inductionId: t.inductionId } });
    const complete = all.every((x) => x.doneAt);
    await prisma.induction.update({ where: { id: t.inductionId }, data: { status: complete ? "COMPLETE" : "IN_PROGRESS" } });
    return res.json({ success: true, complete });
};
