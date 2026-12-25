import { formFields, renderForm, type FormKind } from "../services/gratuityForms.service";
import { Response } from "express";
import { HrmsRequest } from "../middleware/rbac";
import { payrollLevelFor, areaLevelFor, grantsFor } from "../utils/areaAccess";
import { listGratuity, recordPayment } from "../services/gratuity.service";
import * as T from "../services/mgmtTasks.service";
import { AuditService } from "../services/audit.service";

// Every change is written to the audit log with who, what and when, so the trail of decisions is kept.
const audit = (req: HrmsRequest, action: string, id: string, extra?: object) => AuditService.logAction({ userId: req.user?.id, action, moduleName: "HRMS.MgmtTasks", targetEmpno: me(req), newValue: { id, ...extra } }).catch(() => null);

const me = (req: HrmsRequest) => req.user?.employee_id ?? req.employee?.EMPNO ?? "";
// The board belongs to the "Tasks" module in Access & Roles (managers, senior management and admins by default).
// Whoever holds it for everyone sees every task; a manager holding it for their own people sees only what they made or what is pending with them.
const level = (req: HrmsRequest) => areaLevelFor(req, "mgmt_tasks");
const seesAll = async (req: HrmsRequest) => (await grantsFor(req)).mgmt_tasks?.scope === "ALL";
const mayCreate = async (req: HrmsRequest) => (await level(req)) === "edit";
const gate = async (req: HrmsRequest, res: Response) => { if (await level(req)) return true; res.status(403).json({ success: false, message: "Tasks is not switched on for you." }); return false; };

export const getTasks = async (req: HrmsRequest, res: Response) => {
    if (!(await gate(req, res))) return;
    const all = await seesAll(req);
    const [data, ty] = await Promise.all([T.listTasks(me(req), all), T.types()]);
    // Anyone with a login can be tagged; they see only what is tagged to them.
    const prisma = (await import("../prisma/client")).default;
    const holders = new Set((await prisma.user.findMany({ where: { employee_id: { not: "" } }, select: { employee_id: true } })).map((u) => u.employee_id));
    const people = (await (await import("../prisma/client")).default.employee.findMany({ where: { status: "ACTIVE", deletedAt: null }, select: { EMPNO: true, name: true }, orderBy: { name: "asc" } })).filter((e) => holders.has(e.EMPNO));
    return res.json({ success: true, data, types: ty, people: people.map((p) => ({ empNo: p.EMPNO, name: p.name })), canCreate: await mayCreate(req) });
};
export const postTask = async (req: HrmsRequest, res: Response) => {
    if (!(await gate(req, res))) return;
    if (!(await mayCreate(req))) return res.status(403).json({ success: false, message: "Only management can add tasks." });
    const bad = T.check(req.body ?? {}, true);
    if (bad) return res.status(400).json({ success: false, message: bad });
    const id = await T.createTask(me(req), req.body);
    await audit(req, "Added a task", id, { title: req.body.title, type: req.body.type, pendingWith: req.body.pendingWith });
    return res.status(201).json({ success: true, id });
};
export const putTask = async (req: HrmsRequest, res: Response) => {
    if (!(await gate(req, res))) return;
    const id = String(req.params.id), all = await seesAll(req);
    if (!(await T.canSee(id, me(req), all))) return res.status(404).json({ success: false, message: "That task was not found." });
    const body = req.body ?? {};
    // Someone the task is only pending with may mark progress and pass it on; the rest of it is for management.
    if (!(await mayCreate(req))) for (const k of Object.keys(body)) if (k !== "status") delete body[k];
    const bad = T.check(body, false);
    if (bad) return res.status(400).json({ success: false, message: bad });
    await T.updateTask(id, me(req), body);
    await audit(req, "Changed a task", id, body);
    return res.json({ success: true });
};
export const removeTask = async (req: HrmsRequest, res: Response) => {
    if (!(await gate(req, res))) return;
    if (!(await mayCreate(req))) return res.status(403).json({ success: false, message: "Only management can delete tasks." });
    await T.deleteTask(String(req.params.id));
    await audit(req, "Deleted a task", String(req.params.id));
    return res.json({ success: true });
};
export const getNotes = async (req: HrmsRequest, res: Response) => {
    if (!(await gate(req, res))) return;
    const id = String(req.params.id);
    if (!(await T.canSee(id, me(req), await seesAll(req)))) return res.status(404).json({ success: false, message: "That task was not found." });
    return res.json({ success: true, data: await T.notes(id) });
};
export const postNote = async (req: HrmsRequest, res: Response) => {
    if (!(await gate(req, res))) return;
    const id = String(req.params.id), body = String(req.body?.body ?? "").trim();
    if (!body) return res.status(400).json({ success: false, message: "Write a note first." });
    if (!(await T.canSee(id, me(req), await seesAll(req)))) return res.status(404).json({ success: false, message: "That task was not found." });
    await T.addNote(id, me(req), body);
    await audit(req, "Added a note to a task", id);
    return res.status(201).json({ success: true, data: await T.notes(id) });
};

// Gratuity belongs to payroll: whoever may see payroll sees the list; whoever may edit it records payments.
export const getGratuity = async (req: HrmsRequest, res: Response) => {
    if (!(await payrollLevelFor(req))) return res.status(403).json({ success: false, message: "Gratuity is for payroll and management." });
    return res.json({ success: true, ...(await listGratuity()) });
};
export const postGratuityPayment = async (req: HrmsRequest, res: Response) => {
    if ((await payrollLevelFor(req)) !== "edit") return res.status(403).json({ success: false, message: "You can view gratuity but not record payments." });
    const amt = Number(req.body?.amount), emp = String(req.body?.empNo ?? "");
    if (!emp || !Number.isFinite(amt) || amt <= 0) return res.status(400).json({ success: false, message: "Give the employee and an amount." });
    await recordPayment(emp, amt, req.body?.note ? String(req.body.note).slice(0, 200) : undefined, req.user?.id);
    return res.status(201).json({ success: true });
};

const formKind = (v: unknown): FormKind => (v === "death" ? "death" : "gg");
export const getGratuityForm = async (req: HrmsRequest, res: Response) => {
    if (!(await payrollLevelFor(req))) return res.status(403).json({ success: false, message: "Gratuity is for payroll and management." });
    const exit = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.exit ?? "")) ? String(req.query.exit) : undefined;
    const data = await formFields(String(req.params.empNo), formKind(req.query.form), exit);
    return data ? res.json({ success: true, ...data }) : res.status(404).json({ success: false, message: "Employee not found." });
};
export const postGratuityForm = async (req: HrmsRequest, res: Response) => {
    if (!(await payrollLevelFor(req))) return res.status(403).json({ success: false, message: "Gratuity is for payroll and management." });
    const kind = formKind(req.body?.form), format = req.body?.format === "docx" ? "docx" : "pdf";
    const known = await formFields(String(req.params.empNo), kind);
    if (!known) return res.status(404).json({ success: false, message: "Employee not found." });
    const given = (req.body?.values ?? {}) as Record<string, unknown>;
    const values = Object.fromEntries(known.fields.map((x) => [x.key, typeof given[x.key] === "string" ? (given[x.key] as string) : x.value]));
    const file = await renderForm(kind, values, format);
    res.setHeader("Content-Type", format === "docx" ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${kind === "gg" ? "GG-CA-2" : "Death-claim"}-${String(req.params.empNo).replace(/[^\w-]/g, "")}.${format}"`);
    res.setHeader("Cache-Control", "no-store");
    return res.send(file);
};
