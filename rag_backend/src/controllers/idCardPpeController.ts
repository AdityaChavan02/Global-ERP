import { Response } from "express";
import prisma from "../prisma/client";
import { HrmsRequest } from "../middleware/rbac";
import { NotificationService } from "../services/notification.service";
import { nextLetterNo } from "../services/letterNumber.service";
import { renderIdCard } from "../services/idCardPdf.service";
import { hrWho, sameDept, txt, dayKey, addDays, todayKey } from "../utils/hrAccess";

/** ID cards, and uniform / safety-shoe records with a manual daily compliance log. */

const ITEM_TYPES = ["UNIFORM", "SAFETY_SHOES", "PPE"];
const ITEM_STATUS = ["ISSUED", "REPLACED", "RETURNED", "LOST"];

// ── ID cards (HR) ───────────────────────────────────────────────────────────────

export const listIdCards = async (req: HrmsRequest, res: Response) => {
    const w = await hrWho(req);
    if (!w.isHr) return res.status(403).json({ success: false, message: "Only HR manages ID cards." });
    const rows = await prisma.idCard.findMany({ orderBy: { createdAt: "desc" }, take: 500 });
    const emps = new Map((await prisma.employee.findMany({ where: { EMPNO: { in: rows.map((r) => r.employeeId) } }, select: { EMPNO: true, name: true, department: true } })).map((e) => [e.EMPNO, e]));
    return res.json({ success: true, data: rows.map((r) => ({ ...r, name: emps.get(r.employeeId)?.name?.trim() ?? r.employeeId, department: emps.get(r.employeeId)?.department ?? null })) });
};

/** POST /api/id-cards { employeeId, validTo? } - issues a new card (an earlier active card becomes replaced). */
export const issueIdCard = async (req: HrmsRequest, res: Response) => {
    const w = await hrWho(req);
    if (!w.isHr) return res.status(403).json({ success: false, message: "Only HR issues ID cards." });
    const empId = String(req.body?.employeeId ?? "");
    const e = await prisma.employee.findUnique({ where: { EMPNO: empId }, select: { EMPNO: true, deletedAt: true } });
    if (!e || e.deletedAt) return res.status(404).json({ success: false, message: "Employee not found." });
    await prisma.idCard.updateMany({ where: { employeeId: empId, status: "ACTIVE" }, data: { status: "REPLACED" } });
    const { letterNo } = await nextLetterNo("IDCARD");
    const row = await prisma.idCard.create({ data: { employeeId: empId, cardNo: letterNo, issuedOn: todayKey(), validTo: dayKey(req.body?.validTo), issuedBy: w.empno } });
    return res.status(201).json({ success: true, card: row });
};

export const setIdCardStatus = async (req: HrmsRequest, res: Response) => {
    const w = await hrWho(req);
    if (!w.isHr) return res.status(403).json({ success: false, message: "Only HR manages ID cards." });
    const status = String(req.body?.status ?? "");
    if (!["ACTIVE", "LOST", "RETURNED", "REPLACED"].includes(status)) return res.status(400).json({ success: false, message: "Choose a status." });
    return res.json({ success: true, card: await prisma.idCard.update({ where: { id: String(req.params.id) }, data: { status } }) });
};

/** GET /api/id-cards/:id/pdf */
export const idCardPdf = async (req: HrmsRequest, res: Response) => {
    const w = await hrWho(req);
    if (!w.isHr) return res.status(403).json({ success: false, message: "Only HR prints ID cards." });
    const c = await prisma.idCard.findUnique({ where: { id: String(req.params.id) } });
    if (!c) return res.status(404).json({ success: false, message: "Not found." });
    const e = await prisma.employee.findUnique({ where: { EMPNO: c.employeeId }, select: { name: true, designation: true, department: true, bloodGroup: true, photoDataUrl: true, emergencyContactPerson: true, emergencyMobile: true } });
    const pdf = await renderIdCard({ name: e?.name?.trim() ?? c.employeeId, empNo: c.employeeId, designation: e?.designation, department: e?.department, bloodGroup: e?.bloodGroup, photoDataUrl: e?.photoDataUrl, cardNo: c.cardNo, issuedOn: c.issuedOn, validTo: c.validTo, emergencyContact: e?.emergencyContactPerson, emergencyMobile: e?.emergencyMobile });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="IDCard_${c.employeeId}.pdf"`);
    return res.send(pdf);
};

// ── Uniform and safety shoes ────────────────────────────────────────────────────

const canSee = async (req: HrmsRequest) => { const w = await hrWho(req); return { w, ok: w.isHr || w.isHead || w.isDirector }; };

/** GET /api/ppe/items?employeeId= */
export const listItems = async (req: HrmsRequest, res: Response) => {
    const { w, ok } = await canSee(req);
    if (!ok) return res.status(403).json({ success: false, message: "Not allowed." });
    const where: Record<string, unknown> = {};
    if (req.query.employeeId) where.employeeId = String(req.query.employeeId);
    const rows = await prisma.issuedItem.findMany({ where, orderBy: { issuedOn: "desc" }, take: 1000 });
    const emps = new Map((await prisma.employee.findMany({ where: { EMPNO: { in: [...new Set(rows.map((r) => r.employeeId))] } }, select: { EMPNO: true, name: true, department: true } })).map((e) => [e.EMPNO, e]));
    let data = rows.map((r) => ({ ...r, name: emps.get(r.employeeId)?.name?.trim() ?? r.employeeId, department: emps.get(r.employeeId)?.department ?? null }));
    if (!w.isHr && !w.isDirector) data = data.filter((d) => sameDept(d.department, w.department));
    const today = todayKey();
    return res.json({ success: true, data: data.map((d) => ({ ...d, due: d.status === "ISSUED" && !!d.replaceDueOn && d.replaceDueOn <= addDays(today, 30), overdue: d.status === "ISSUED" && !!d.replaceDueOn && d.replaceDueOn < today })) });
};

/** POST /api/ppe/items { employeeId, itemType, itemName, size, quantity, issuedOn, replaceInMonths? | replaceDueOn?, remarks } - HR only. */
export const issueItem = async (req: HrmsRequest, res: Response) => {
    const w = await hrWho(req);
    if (!w.isHr) return res.status(403).json({ success: false, message: "Only HR records issued items." });
    const b = req.body ?? {};
    const itemType = String(b.itemType ?? "");
    if (!ITEM_TYPES.includes(itemType)) return res.status(400).json({ success: false, message: "Choose uniform, safety shoes or other protective item." });
    const e = await prisma.employee.findUnique({ where: { EMPNO: String(b.employeeId ?? "") }, select: { EMPNO: true } });
    if (!e) return res.status(404).json({ success: false, message: "Employee not found." });
    const issuedOn = dayKey(b.issuedOn) ?? todayKey();
    const months = Math.floor(Number(b.replaceInMonths) || 0);
    let due = dayKey(b.replaceDueOn);
    if (!due && months > 0) { const d = new Date(`${issuedOn}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + months); due = d.toISOString().slice(0, 10); }
    const row = await prisma.issuedItem.create({
        data: { employeeId: e.EMPNO, itemType, itemName: txt(b.itemName, 120) ?? (itemType === "SAFETY_SHOES" ? "Safety shoes" : itemType === "UNIFORM" ? "Uniform" : "Protective item"), size: txt(b.size, 20), quantity: Math.max(1, Math.min(20, Math.floor(Number(b.quantity) || 1))), issuedOn, replaceDueOn: due, remarks: txt(b.remarks, 300), issuedBy: w.empno },
    });
    return res.status(201).json({ success: true, item: row });
};

/** PATCH /api/ppe/items/:id { status, remarks? } - replaced, returned or lost. A replacement creates the new issue itself. */
export const updateItem = async (req: HrmsRequest, res: Response) => {
    const w = await hrWho(req);
    if (!w.isHr) return res.status(403).json({ success: false, message: "Only HR changes these records." });
    const it = await prisma.issuedItem.findUnique({ where: { id: String(req.params.id) } });
    if (!it) return res.status(404).json({ success: false, message: "Not found." });
    const status = String(req.body?.status ?? "");
    if (!ITEM_STATUS.includes(status)) return res.status(400).json({ success: false, message: "Choose a status." });
    const row = await prisma.issuedItem.update({ where: { id: it.id }, data: { status, replacedOn: status === "REPLACED" ? todayKey() : it.replacedOn, ...("remarks" in (req.body ?? {}) ? { remarks: txt(req.body.remarks, 300) } : {}) } });
    return res.json({ success: true, item: row });
};

/** POST /api/ppe/remind - tells people whose item is due or overdue for replacement. */
export const remindDue = async (req: HrmsRequest, res: Response) => {
    const w = await hrWho(req);
    if (!w.isHr) return res.status(403).json({ success: false, message: "Only HR sends reminders." });
    const limit = addDays(todayKey(), 30);
    const rows = await prisma.issuedItem.findMany({ where: { status: "ISSUED", replaceDueOn: { not: null, lte: limit } } });
    let sent = 0;
    for (const r of rows) {
        await NotificationService.send({ recipientEmployeeId: r.employeeId, type: "ppe_replacement_due", title: `${r.itemName} replacement due`, body: `Your ${r.itemName.toLowerCase()} is due for replacement on ${r.replaceDueOn}. Please meet HR.`, relatedEntityType: "IssuedItem", relatedEntityId: r.id, dedupeKey: `ppe:${r.id}:${todayKey()}` }).catch(() => undefined);
        sent++;
    }
    return res.json({ success: true, sent });
};

/** POST /api/ppe/compliance { employeeId, logDate, itemType, remarks? } - a day the person did not wear the required item. HR or the department head. */
export const logNonCompliance = async (req: HrmsRequest, res: Response) => {
    const w = await hrWho(req);
    if (!w.isHr && !w.isHead) return res.status(403).json({ success: false, message: "Only HR or a department head can log this." });
    const b = req.body ?? {};
    const itemType = String(b.itemType ?? "");
    if (!ITEM_TYPES.includes(itemType)) return res.status(400).json({ success: false, message: "Choose what was missing." });
    const logDate = dayKey(b.logDate) ?? todayKey();
    if (logDate > todayKey()) return res.status(400).json({ success: false, message: "That day has not happened yet." });
    const e = await prisma.employee.findUnique({ where: { EMPNO: String(b.employeeId ?? "") }, select: { EMPNO: true, department: true } });
    if (!e) return res.status(404).json({ success: false, message: "Employee not found." });
    if (!w.isHr && !sameDept(w.department, e.department)) return res.status(403).json({ success: false, message: "You can log only for your own department." });
    const row = await prisma.complianceLog.upsert({
        where: { employeeId_logDate_itemType: { employeeId: e.EMPNO, logDate, itemType } },
        update: { remarks: txt(b.remarks, 300), loggedBy: w.empno }, create: { employeeId: e.EMPNO, logDate, itemType, remarks: txt(b.remarks, 300), loggedBy: w.empno },
    });
    return res.status(201).json({ success: true, entry: row });
};

export const deleteCompliance = async (req: HrmsRequest, res: Response) => {
    const w = await hrWho(req);
    if (!w.isHr) return res.status(403).json({ success: false, message: "Only HR removes a log entry." });
    await prisma.complianceLog.delete({ where: { id: String(req.params.id) } }).catch(() => undefined);
    return res.json({ success: true });
};

/** GET /api/ppe/compliance?from=&to=&employeeId= - entries and a count per person. */
export const listCompliance = async (req: HrmsRequest, res: Response) => {
    const { w, ok } = await canSee(req);
    if (!ok) return res.status(403).json({ success: false, message: "Not allowed." });
    const from = dayKey(req.query.from) ?? addDays(todayKey(), -30), to = dayKey(req.query.to) ?? todayKey();
    const rows = await prisma.complianceLog.findMany({ where: { logDate: { gte: from, lte: to }, ...(req.query.employeeId ? { employeeId: String(req.query.employeeId) } : {}) }, orderBy: { logDate: "desc" }, take: 1000 });
    const emps = new Map((await prisma.employee.findMany({ where: { EMPNO: { in: [...new Set(rows.map((r) => r.employeeId))] } }, select: { EMPNO: true, name: true, department: true } })).map((e) => [e.EMPNO, e]));
    let data = rows.map((r) => ({ ...r, name: emps.get(r.employeeId)?.name?.trim() ?? r.employeeId, department: emps.get(r.employeeId)?.department ?? null }));
    if (!w.isHr && !w.isDirector) data = data.filter((d) => sameDept(d.department, w.department));
    const perPerson: Record<string, { name: string; count: number }> = {};
    for (const d of data) { (perPerson[d.employeeId] ||= { name: d.name, count: 0 }).count++; }
    return res.json({ success: true, from, to, data, perPerson: Object.entries(perPerson).map(([employeeId, v]) => ({ employeeId, ...v })).sort((a, b) => b.count - a.count) });
};
