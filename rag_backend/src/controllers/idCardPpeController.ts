import { Response } from "express";
import prisma from "../prisma/client";
import { HrmsRequest } from "../middleware/rbac";
import { NotificationService } from "../services/notification.service";
import { nextLetterNo } from "../services/letterNumber.service";
import { renderIdCard } from "../services/idCardPdf.service";
import { hrWho, sameDept, txt, dayKey, addDays, todayKey } from "../utils/hrAccess";
import { payrollLevelFor } from "../utils/areaAccess";


/** ID cards, and uniform / safety-shoe records with a manual daily compliance log. */

const ITEM_TYPES = ["UNIFORM", "SAFETY_SHOES", "PPE", "ID_CARD", "HELMET"];

const ITEM_STATUS = ["ISSUED", "REPLACED", "RETURNED", "LOST"];

// ── ID cards (HR) ───────────────────────────────────────────────────────────────

export const listIdCards = async (req: HrmsRequest, res: Response) => {
    const w = await hrWho(req, "records");
    if (!w.isHr) return res.status(403).json({ success: false, message: "Only HR manages ID cards." });
    const rows = await prisma.idCard.findMany({ orderBy: { createdAt: "desc" }, take: 500 });
    const emps = new Map((await prisma.employee.findMany({ where: { EMPNO: { in: rows.map((r) => r.employeeId) } }, select: { EMPNO: true, name: true, department: true } })).map((e) => [e.EMPNO, e]));
    return res.json({ success: true, data: rows.map((r) => ({ ...r, name: emps.get(r.employeeId)?.name?.trim() ?? r.employeeId, department: emps.get(r.employeeId)?.department ?? null })) });
};

/** POST /api/id-cards { employeeId, validTo? } - issues a new card (an earlier active card becomes replaced). */
export const issueIdCard = async (req: HrmsRequest, res: Response) => {
    const w = await hrWho(req, "records");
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
    const w = await hrWho(req, "records");
    if (!w.isHr) return res.status(403).json({ success: false, message: "Only HR manages ID cards." });
    const status = String(req.body?.status ?? "");
    if (!["ACTIVE", "LOST", "RETURNED", "REPLACED"].includes(status)) return res.status(400).json({ success: false, message: "Choose a status." });
    return res.json({ success: true, card: await prisma.idCard.update({ where: { id: String(req.params.id) }, data: { status } }) });
};

/** GET /api/id-cards/:id/pdf */
export const idCardPdf = async (req: HrmsRequest, res: Response) => {
    const w = await hrWho(req, "records");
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

const canSee = async (req: HrmsRequest) => { const w = await hrWho(req, "records"); return { w, ok: w.canRead || w.isHead || w.isDirector }; };

/** GET /api/ppe/items?employeeId= */
export const listItems = async (req: HrmsRequest, res: Response) => {
    const { w, ok } = await canSee(req);
    if (!ok) return res.status(403).json({ success: false, message: "Not allowed." });
    const where: Record<string, unknown> = {};
    if (req.query.employeeId) where.employeeId = String(req.query.employeeId);
    const rows = await prisma.issuedItem.findMany({ where, orderBy: { issuedOn: "desc" }, take: 1000 });
    const emps = new Map((await prisma.employee.findMany({ where: { EMPNO: { in: [...new Set(rows.map((r) => r.employeeId))] } }, select: { EMPNO: true, name: true, department: true } })).map((e) => [e.EMPNO, e]));
    let data = rows.map((r) => ({ ...r, name: emps.get(r.employeeId)?.name?.trim() ?? r.employeeId, department: emps.get(r.employeeId)?.department ?? null }));
    if (!w.canRead && !w.isDirector) data = data.filter((d) => sameDept(d.department, w.department));
    const today = todayKey();
    return res.json({ success: true, data: data.map((d) => ({ ...d, due: d.status === "ISSUED" && !!d.replaceDueOn && d.replaceDueOn <= addDays(today, 30), overdue: d.status === "ISSUED" && !!d.replaceDueOn && d.replaceDueOn < today })) });
};

/** POST /api/ppe/items { employeeId, itemType, itemName, size, quantity, issuedOn, replaceInMonths? | replaceDueOn?, remarks } - HR only. */
export const issueItem = async (req: HrmsRequest, res: Response) => {
    const w = await hrWho(req, "records");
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
    const w = await hrWho(req, "records");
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
    const w = await hrWho(req, "records");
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
    const w = await hrWho(req, "records");
    const anyone = await mayLogAnyone(req, w);
    if (!anyone && !w.isHead) return res.status(403).json({ success: false, message: "Only HR, a department head, Finance or the director can log this." });
    const b = req.body ?? {};

    const itemType = String(b.itemType ?? "");
    if (!ITEM_TYPES.includes(itemType)) return res.status(400).json({ success: false, message: "Choose what was not added yet." });
    const logDate = dayKey(b.logDate) ?? todayKey();
    if (logDate > todayKey()) return res.status(400).json({ success: false, message: "That day has not happened yet." });
    const e = await prisma.employee.findUnique({ where: { EMPNO: String(b.employeeId ?? "") }, select: { EMPNO: true, department: true } });
    if (!e) return res.status(404).json({ success: false, message: "Employee not found." });
    if (!anyone && !sameDept(w.department, e.department)) return res.status(403).json({ success: false, message: "You can log only for your own department." });
    // An optional picture: a small JPEG taken on the spot.
    let photo: Buffer | null = null;
    if (typeof b.photo === "string" && b.photo) {
        const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(b.photo);
        photo = m ? Buffer.from(m[1], "base64") : null;
        if (!photo || photo.length > 700_000 || photo[0] !== 0xff || photo[1] !== 0xd8) return res.status(400).json({ success: false, message: "The picture could not be used. Take it again." });
    }
    const row = await prisma.complianceLog.upsert({

        where: { employeeId_logDate_itemType: { employeeId: e.EMPNO, logDate, itemType } },
        update: { remarks: txt(b.remarks, 300), loggedBy: w.empno }, create: { employeeId: e.EMPNO, logDate, itemType, remarks: txt(b.remarks, 300), loggedBy: w.empno },
    });
    if (photo) await prisma.$executeRaw`insert into hr_ppe_photos (log_id, data) values (${row.id}, ${photo}) on conflict (log_id) do update set data = ${photo}, created_at = now()`;
    return res.status(201).json({ success: true, entry: row });
};

/** Finance
, the director and HR may log for anyone; a department head only for their own department. */
async function mayLogAnyone(req: HrmsRequest, w: { isHr: boolean; isDirector: boolean }): Promise<boolean> {
    return w.isHr || w.isDirector || (await payrollLevelFor(req)) === "edit";
}

/** GET /api/ppe/compliance/:id/photo */
export const compliancePhoto = async (req: HrmsRequest, res: Response) => {
    const w = await hrWho(req, "records");
    const row = await prisma.complianceLog.findUnique({ where: { id: String(req.params.id) } });
    if (!row) return res.status(404).json({ success: false, message: "Not found." });
    const own = req.user?.employee_id === row.employeeId;
    const e = await prisma.employee.findUnique({ where: { EMPNO: row.employeeId }, select: { department: true } });
    if (!own && !(await mayLogAnyone(req, w)) && !(w.isHead && sameDept(w.department, e?.department ?? null))) return res.status(403).json({ success: false, message: "Not allowed." });
    const rows = await prisma.$queryRaw<{ data: Buffer }[]>`select data from hr_ppe_photos where log_id = ${row.id}`;
    if (!rows[0]) return res.status(404).json({ success: false, message: "No picture." });
    res.setHeader("Content-Type", "image/jpeg");
    res.setHeader("Cache-Control", "private, no-store");
    return res.send(Buffer.from(rows[0].data));
};

export const deleteCompliance = async (req: HrmsRequest, res: Response) => {

    const w = await hrWho(req, "records");
    if (!w.isHr) return res.status(403).json({ success: false, message: "Only HR removes a log entry." });
    await prisma.$executeRaw`delete from hr_ppe_photos where log_id = ${String(req.params.id)}`;
    await prisma.complianceLog.delete({ where: { id: String(req.params.id) } }).catch(() => undefined);

    return res.json({ success: true });
};

/** GET /api/ppe/compliance?from=&to=&employeeId= - entries and a count per person. */
export const listCompliance = async (req: HrmsRequest, res: Response) => {
    const w = await hrWho(req, "records");
    const anyone = await mayLogAnyone(req, w);
    if (!anyone && !w.isHead) return res.status(403).json({ success: false, message: "Not allowed." });

    const from = dayKey(req.query.from) ?? addDays(todayKey(), -30), to = dayKey(req.query.to) ?? todayKey();
    const rows = await prisma.complianceLog.findMany({ where: { logDate: { gte: from, lte: to }, ...(req.query.employeeId ? { employeeId: String(req.query.employeeId) } : {}) }, orderBy: { logDate: "desc" }, take: 1000 });
    const emps = new Map((await prisma.employee.findMany({ where: { EMPNO: { in: [...new Set(rows.map((r) => r.employeeId))] } }, select: { EMPNO: true, name: true, department: true } })).map((e) => [e.EMPNO, e]));
    let data = rows.map((r) => ({ ...r, name: emps.get(r.employeeId)?.name?.trim() ?? r.employeeId, department: emps.get(r.employeeId)?.department ?? null }));
    if (!anyone) data = data.filter((d) => sameDept(d.department, w.department));
    const withPhoto = new Set((await prisma.$queryRaw<{ log_id: string }[]>`select log_id from hr_ppe_photos`).map((p) => p.log_id));
    data = data.map((d) => ({ ...d, hasPhoto: withPhoto.has(d.id) }));
    const perPerson
: Record<string, { name: string; count: number }> = {};
    for (const d of data) { (perPerson[d.employeeId] ||= { name: d.name, count: 0 }).count++; }
    return res.json({ success: true, from, to, data, perPerson: Object.entries(perPerson).map(([employeeId, v]) => ({ employeeId, ...v })).sort((a, b) => b.count - a.count) });
};
