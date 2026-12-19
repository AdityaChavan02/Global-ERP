import { Router, Response, NextFunction } from "express";
import QRCode from "qrcode";
import prisma from "../prisma/client";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, loadEmployeeContext, HrmsRequest } from "../middleware/rbac";
import { grantsFor } from "../utils/areaAccess";
import { AuditService } from "../services/audit.service";
import { uploadDocumentMiddleware } from "../middleware/documentUpload";
import { readAssetInvoice } from "../services/assetInvoiceRead.service";
import * as S from "../services/assetRegister.service";
import * as P from "../services/assetParts.service";
import { Who, same, maySee } from "../services/assetParts.service";

/**
 * The asset register. The "assets" module in Access & Roles decides who may do what:
 *  - Edit, everyone (HR and finance & compliance by default): everything.
 *  - View, everyone: see every asset and consumable. Senior management also sees the cost forecast and approves it.
 *  - Only below them (department heads by default): their own department's assets; a head, or anyone given edit,
 *    reports problems, logs maintenance and moves consumables there.
 *  - Anyone: their own assets, and report a problem with them.
 */
const router = Router();
export const guard = [authMiddleware, requireAuth, loadEmployeeContext];

export async function who(req: HrmsRequest): Promise<Who> {
    const empno = req.user?.employee_id ?? "";
    const role = String(req.user?.role ?? "");
    const g = (await grantsFor(req)).assets;
    const all = !!g && g.scope === "ALL";
    const headRole = role === "TEAM_LEADER" || role === "SENIOR_MANAGER";
    const emp = empno ? await prisma.employee.findUnique({ where: { EMPNO: empno }, select: { department: true } }) : null;
    return {
        empno, all, manage: all && g!.level === "edit",
        senior: !!g && ["MANAGEMENT", "SENIOR_MANAGER", "DIRECTOR"].includes(role),
        dept: !!g && (g.scope === "BELOW" || headRole),
        head: !!g && (headRole || g.level === "edit"),
        department: emp?.department ?? null,
    };
}
export const mayLook = (w: Who) => w.all || w.dept;
export const no = (res: Response, message = "You do not have access to this.") => res.status(403).json({ success: false, message });

export const run = (work: (req: HrmsRequest, res: Response, w: Who) => Promise<unknown>) => async (req: HrmsRequest, res: Response, next: NextFunction) => {
    try {
        await work(req, res, await who(req));
    } catch (e: any) {
        if (e instanceof S.AssetError) return void res.status(400).json({ success: false, message: e.message });
        if (e?.code === "P2002") return void res.status(409).json({ success: false, message: "That ID or barcode is already used by another asset." });
        next(e);
    }
};

export const audit = (req: HrmsRequest, action: string, recordId: string, newValue?: object) =>
    AuditService.logAction({ userId: req.user?.id, action, moduleName: "HRMS.Assets", recordId, entityType: "Asset", entityId: recordId, newValue }).catch(() => undefined);

export async function names(empnos: (string | null)[]) {
    const rows = await prisma.employee.findMany({ where: { EMPNO: { in: empnos.filter(Boolean) as string[] } }, select: { EMPNO: true, name: true } });
    return new Map(rows.map((r) => [r.EMPNO, r.name.trim()]));
}

export async function find(id: string) {
    const a = await prisma.asset.findFirst({ where: { deletedAt: null, OR: [{ id }, { code: { equals: id, mode: "insensitive" } }, { barcode: id }] } });
    return a;
}

router.get("/asset-register/meta", ...guard, run(async (_req, res, w) => {
    const departments = (await prisma.employee.findMany({ where: { status: "ACTIVE", department: { not: null } }, select: { department: true }, distinct: ["department"] })).map((d) => d.department!).sort();
    res.json({ success: true, categories: S.CATEGORIES, departments, me: { manage: w.manage, senior: w.senior, head: w.head, department: w.department } });
}));

router.get("/asset-register/items", ...guard, run(async (_req, res, w) => {
    if (!mayLook(w)) return no(res);
    await S.mirrorOnboardingAssets();
    const rows = await prisma.asset.findMany({ where: { deletedAt: null }, orderBy: { code: "asc" } });
    const byId = new Map(rows.map((a) => [a.id, a]));
    const seen = rows.filter((a) => maySee(w, P.topOf(a, byId)));
    const by = await names(seen.map((a) => a.assignedTo));
    res.json({ success: true, data: seen.map((a) => ({ ...a, assignedName: a.assignedTo ? by.get(a.assignedTo) ?? a.assignedTo : null })) });
}));

router.get("/asset-register/mine", ...guard, run(async (_req, res, w) => {
    await S.mirrorOnboardingAssets();
    const rows = w.empno ? await prisma.asset.findMany({ where: { deletedAt: null, assignedTo: w.empno }, orderBy: { code: "asc" } }) : [];
    const inside = rows.length ? await P.allParts() : [];
    res.json({ success: true, data: rows.map((a) => ({ ...a, parts: P.descendants(a.id, inside).map((x) => ({ id: x.id, name: x.name, code: x.code, status: x.status })) })) });
}));

/** One asset with its history: by id, by its code, or by a scanned barcode. */
router.get("/asset-register/items/:id", ...guard, run(async (req, res, w) => {
    const a = await find(String(req.params.id));
    if (!a) return res.status(404).json({ success: false, message: "No asset has this code." });
    if (!(await P.maySeeAsset(w, a))) return no(res, "This asset belongs to another department.");
    const events = await prisma.assetEvent.findMany({ where: { assetId: a.id }, orderBy: { createdAt: "desc" }, take: 100 });
    const by = await names([a.assignedTo, ...events.flatMap((e) => [e.byEmpno, e.fromEmpno, e.toEmpno])]);
    const n = (id: string | null) => (id ? by.get(id) ?? id : null);
    res.json({ success: true, data: { ...a, assignedName: n(a.assignedTo), events: events.map((e) => ({ ...e, byName: n(e.byEmpno), fromName: n(e.fromEmpno), toName: n(e.toEmpno) })) } });
}));

router.get("/asset-register/items/:id/label", ...guard, run(async (req, res, w) => {
    const a = await find(String(req.params.id));
    if (!a || !(await P.maySeeAsset(w, a))) return res.status(404).json({ success: false, message: "Asset not found." });
    const content = a.barcode || a.code;
    res.json({ success: true, code: a.code, name: a.name, qr: await QRCode.toDataURL(content, { margin: 1, width: 360 }) });
}));

/** Reads an invoice and proposes the asset's details. Nothing is saved here; the person confirms the filled form. */
router.post("/asset-register/read-invoice", ...guard, uploadDocumentMiddleware, run(async (req, res, w) => {
    if (!w.manage) return no(res, "Only someone who manages assets can add assets.");
    const file = (req as HrmsRequest & { file?: Express.Multer.File }).file;
    if (!file) throw new S.AssetError("Choose the invoice.");
    if (file.size > 10 * 1024 * 1024) throw new S.AssetError("Files up to 10 MB are accepted.");
    const browserText = typeof req.body?.browserText === "string" ? req.body.browserText : "";
    const data = await readAssetInvoice(file.buffer, file.mimetype, browserText).catch(() => null);
    if (!data) return res.json({ success: true, data: { name: null, category: null, vendorName: null, vendorGstin: null, invoiceNumber: null, purchaseDate: null, purchaseCost: null, serial: null, warrantyUntil: null, readWith: "none", warnings: [], readId: null } });
    const { texts, ...proposed } = data;
    // Kept so that the person's corrections become labelled examples; a failure to save it must not stop the reading.
    const row = await prisma.assetInvoiceRead.create({ data: { byEmpno: w.empno, readWith: data.readWith, serverText: texts?.server ?? "", browserText: texts?.browser ?? "", proposed: proposed as object } }).catch(() => null);
    res.json({ success: true, data: { ...proposed, readId: row?.id ?? null } });
}));

/** The person confirmed the form: what they ended up with is stored beside what was proposed. */
router.post("/asset-register/reads/:id/confirm", ...guard, run(async (req, res, w) => {
    const row = await prisma.assetInvoiceRead.findUnique({ where: { id: String(req.params.id) } });
    if (!row || row.byEmpno !== w.empno) return res.status(404).json({ success: false, message: "Not found." });
    const b = (req.body?.final ?? {}) as Record<string, unknown>;
    const pick = (k: string) => (typeof b[k] === "string" || typeof b[k] === "number" ? String(b[k]).slice(0, 200) : null);
    const final = Object.fromEntries(["name", "category", "vendorName", "vendorGstin", "invoiceNumber", "purchaseDate", "purchaseCost", "serial", "warrantyUntil"].map((k) => [k, pick(k)]));
    await prisma.assetInvoiceRead.update({ where: { id: row.id }, data: { final, confirmedAt: new Date() } });
    res.json({ success: true });
}));

router.post("/asset-register/items", ...guard, run(async (req, res, w) => {
    if (!w.manage) return no(res, "Only someone who manages assets can add assets.");
    const input = S.assetInput(req.body ?? {});
    if (!input.name) throw new S.AssetError("Give the asset a name.");
    const code = String(req.body?.code ?? "").trim().slice(0, 40) || (await S.nextCode());
    if (!input.nextMaintenanceOn && input.maintenanceDays) input.nextMaintenanceOn = S.addDays((input.lastMaintenanceOn as string) || (input.purchaseDate as string) || S.today(), input.maintenanceDays as number);
    const a = await prisma.asset.create({ data: { ...(input as { name: string }), code, createdBy: w.empno, events: { create: { type: "CREATED", byEmpno: w.empno } } } });
    await audit(req, "Added an asset", a.id, { code, name: a.name });
    res.status(201).json({ success: true, data: a });
}));

router.patch("/asset-register/items/:id", ...guard, run(async (req, res, w) => {
    if (!w.manage) return no(res, "Only someone who manages assets can change assets.");
    const a = await find(String(req.params.id));
    if (!a) return res.status(404).json({ success: false, message: "Asset not found." });
    const input = S.assetInput(req.body ?? {});
    delete input.status; // status changes are their own record
    if (a.parentId) delete input.department; // a part is wherever its machine is
    if ("name" in input && !input.name) throw new S.AssetError("Give the asset a name.");
    const code = "code" in (req.body ?? {}) ? String(req.body.code).trim().slice(0, 40) || a.code : a.code;
    const changed = Object.keys(input).filter((k) => JSON.stringify((a as any)[k] ?? null) !== JSON.stringify(input[k] ?? null));
    const row = await prisma.asset.update({ where: { id: a.id }, data: { ...(input as object), code, events: { create: { type: "EDITED", byEmpno: w.empno, note: changed.concat(code !== a.code ? ["code"] : []).join(", ") || "no change" } } } });
    await P.followParent(a.id);
    await audit(req, "Changed an asset", a.id, { changed });
    res.json({ success: true, data: row });
}));

/** Kept, not erased: it leaves the lists and its history stays. */
router.delete("/asset-register/items/:id", ...guard, run(async (req, res, w) => {
    if (!w.manage) return no(res, "Delete assets is done by someone who manages assets. Please ask them if you need a hand.");
    const a = await find(String(req.params.id));
    if (!a) return res.status(404).json({ success: false, message: "Asset not found." });
    if (await prisma.asset.count({ where: { parentId: a.id, deletedAt: null } })) throw new S.AssetError("Take its parts out first.");
    await prisma.asset.update({ where: { id: a.id }, data: { parentId: null, deletedAt: new Date(), barcode: null, code: `${a.code} (deleted ${Date.now()})`, events: { create: { type: "DELETED", byEmpno: w.empno, note: String(req.body?.note ?? "").slice(0, 300) || null } } } });
    await audit(req, "Deleted an asset", a.id, { code: a.code });
    res.json({ success: true });
}));

/** Give it to a person, move it to another, or take it back (employeeId empty). */
router.post("/asset-register/items/:id/assign", ...guard, run(async (req, res, w) => {
    if (!w.manage) return no(res, "Only someone who manages assets can give out assets.");
    const a = await find(String(req.params.id));
    if (!a) return res.status(404).json({ success: false, message: "Asset not found." });
    if (a.parentId) throw new S.AssetError("This is a part inside another asset. Take it out first, or give the whole asset.");
    const to = String(req.body?.employeeId ?? "").trim() || null;
    const on = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body?.date ?? "")) ? String(req.body.date) : S.today();
    const note = String(req.body?.note ?? "").trim().slice(0, 300) || null;
    let department = a.department;
    if (to) {
        const e = await prisma.employee.findFirst({ where: { EMPNO: to, deletedAt: null, status: "ACTIVE" }, select: { department: true } });
        if (!e) throw new S.AssetError("Choose a person who is working here now.");
        if (to === a.assignedTo) throw new S.AssetError("This person already has it.");
        department = e.department ?? department;
    } else if (!a.assignedTo) throw new S.AssetError("It is not with anyone.");
    const type = !to ? "RETURNED" : a.assignedTo ? "REASSIGNED" : "ASSIGNED";
    const row = await prisma.asset.update({
        where: { id: a.id },
        data: { assignedTo: to, department, issueDate: to ? on : a.issueDate, returnDate: to ? null : on, events: { create: { type, doneOn: on, fromEmpno: a.assignedTo, toEmpno: to, note, byEmpno: w.empno } } },
    });
    await P.followParent(a.id);
    if (to) await S.tell([to], "asset_assigned", `An asset was given to you: ${a.name}`, `${a.code}. See it under Assets.`, a.id, `asset-given:${a.id}:${Date.now()}`);
    await audit(req, to ? "Gave an asset" : "Took an asset back", a.id, { from: a.assignedTo, to });
    res.json({ success: true, data: row });
}));

router.post("/asset-register/items/:id/status", ...guard, run(async (req, res, w) => {
    const a = await find(String(req.params.id));
    if (!a || !(await P.maySeeAsset(w, a))) return res.status(404).json({ success: false, message: "Asset not found." });
    if (!(w.manage || (w.head && same(w.department, a.department)) || a.assignedTo === w.empno)) return no(res);
    const status = String(req.body?.status ?? "");
    if (!S.STATUSES.includes(status)) throw new S.AssetError("Choose the condition.");
    const note = String(req.body?.note ?? "").trim().slice(0, 500) || null;
    if (status !== "HEALTHY" && !note) throw new S.AssetError("Say what is wrong.");
    const row = await prisma.asset.update({ where: { id: a.id }, data: { status, events: { create: { type: status === "NOT_HEALTHY" ? "BREAKDOWN" : "STATUS", note: `${status}${note ? `: ${note}` : ""}`, byEmpno: w.empno } } } });
    if (status !== "HEALTHY" && status !== a.status) {
        await S.tell([...(await S.assetManagers()), ...(await S.departmentHeadsOf(a.department))].filter((x) => x !== w.empno), "asset_problem", `${status === "NOT_HEALTHY" ? "Not healthy" : "Needs maintenance"}: ${a.name}`, `${a.code}. ${note}`, a.id, `asset-problem:${a.id}:${Date.now()}`);
    }
    res.json({ success: true, data: row });
}));

router.post("/asset-register/items/:id/maintenance", ...guard, run(async (req, res, w) => {
    const a = await find(String(req.params.id));
    if (!a) return res.status(404).json({ success: false, message: "Asset not found." });
    if (!(w.manage || (w.head && same(w.department, a.department)))) return no(res, "Only the department head or someone who manages assets can record maintenance.");
    const on = String(req.body?.doneOn ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(on) || on > S.today()) throw new S.AssetError("Choose the day it was done (not in the future).");
    const note = String(req.body?.note ?? "").trim().slice(0, 500);
    if (!note) throw new S.AssetError("Say what was done.");
    const cost = req.body?.cost === "" || req.body?.cost == null ? null : Number(req.body.cost);
    if (cost !== null && !(cost >= 0)) throw new S.AssetError("The cost needs to be zero or more.");
    const days = Number(req.body?.maintenanceDays) > 0 ? Math.round(Number(req.body.maintenanceDays)) : a.maintenanceDays;
    const latest = !a.lastMaintenanceOn || on >= a.lastMaintenanceOn;
    const next = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body?.nextOn ?? "")) ? String(req.body.nextOn) : latest && days ? S.addDays(on, days) : a.nextMaintenanceOn;
    const machineId = (await P.rootOf(a)).id;
    const row = await prisma.asset.update({
        where: { id: a.id },
        data: {
            maintenanceDays: days, lastMaintenanceOn: latest ? on : a.lastMaintenanceOn, nextMaintenanceOn: next,
            status: req.body?.healthyNow === false ? a.status : "HEALTHY",
            events: { create: { type: "MAINTENANCE", machineId, doneOn: on, cost, performedBy: String(req.body?.performedBy ?? "").trim().slice(0, 120) || null, note, byEmpno: w.empno } },
        },
    });
    await audit(req, "Recorded maintenance", a.id, { on, cost, next });
    res.status(201).json({ success: true, data: row });
}));

router.get("/asset-register/costs", ...guard, run(async (req, res, w) => {
    if (!(w.manage || w.senior)) return no(res);
    const months = [3, 6, 12].includes(Number(req.query.months)) ? Number(req.query.months) : 6;
    const lines = await S.forecast(months);
    const decided = await prisma.assetEvent.findMany({ where: { type: { in: ["COST_APPROVED", "RAISED"] }, assetId: { in: lines.map((l) => l.assetId) } }, orderBy: { createdAt: "desc" } });
    const spent = await prisma.assetEvent.aggregate({ where: { type: { in: P.SPEND }, createdAt: { gte: new Date(Date.now() - 365 * 86_400_000) } }, _sum: { cost: true } });
    const data = lines.map((l) => {
        const d = decided.find((x) => x.assetId === l.assetId && x.doneOn === l.dueOn);
        return { ...l, decision: d ? d.type : null };
    });
    res.json({ success: true, months, total: data.reduce((s, l) => s + l.cost, 0), spentLastYear: spent._sum.cost ?? 0, data });
}));

/** Senior management approves a forecast amount, or sends it to HR and the department head to act on. */
router.post("/asset-register/items/:id/cost-decision", ...guard, run(async (req, res, w) => {
    if (!w.senior) return no(res, "Approve or raise a cost is done by senior management. Please ask them if you need a hand.");
    const a = await find(String(req.params.id));
    if (!a) return res.status(404).json({ success: false, message: "Asset not found." });
    const decision = req.body?.decision === "APPROVED" ? "COST_APPROVED" : req.body?.decision === "RAISED" ? "RAISED" : null;
    if (!decision) throw new S.AssetError("Choose approve or raise.");
    const dueOn = String(req.body?.dueOn ?? "");
    const cost = Number(req.body?.cost) >= 0 ? Number(req.body.cost) : null;
    const note = String(req.body?.note ?? "").trim().slice(0, 500) || null;
    await prisma.assetEvent.create({ data: { assetId: a.id, type: decision, doneOn: dueOn, cost, note, byEmpno: w.empno } });
    await S.tell([...(await S.assetManagers()), ...(await S.departmentHeadsOf(a.department))].filter((x) => x !== w.empno), "asset_cost", `${decision === "RAISED" ? "Please look at" : "Cost approved"}: ${a.name}`, `${a.code}${cost != null ? `, Rs. ${cost.toLocaleString("en-IN")}` : ""}${dueOn ? `, due ${dueOn}` : ""}.${note ? ` ${note}` : ""}`, a.id, `asset-cost:${a.id}:${dueOn}:${decision}`);
    await audit(req, decision === "RAISED" ? "Raised an asset cost" : "Approved an asset cost", a.id, { dueOn, cost });
    res.status(201).json({ success: true });
}));

// ── Consumables: tracked by quantity ──────────────────────────────────────────

router.get("/asset-register/consumables", ...guard, run(async (_req, res, w) => {
    if (!mayLook(w)) return no(res);
    const all = await S.consumableList();
    res.json({ success: true, data: w.all ? all : all.filter((c) => same(c.department, w.department)) });
}));

router.post("/asset-register/consumables", ...guard, run(async (req, res, w) => {
    if (!w.manage) return no(res, "Only someone who manages assets can add items.");
    const b = req.body ?? {};
    const name = String(b.name ?? "").trim().slice(0, 120);
    if (!name) throw new S.AssetError("Name the item.");
    const opening = Math.max(0, Number(b.stock) || 0);
    const c = await prisma.consumable.create({
        data: {
            name, unit: String(b.unit ?? "").trim().slice(0, 30) || "pieces", department: String(b.department ?? "").trim() || null, reorderLevel: Math.max(0, Number(b.reorderLevel) || 0),
            stock: opening, unitCost: Number(b.unitCost) > 0 ? Number(b.unitCost) : null, supplier: String(b.supplier ?? "").trim().slice(0, 200) || null,
            ...(opening ? { moves: { create: { type: "IN", quantity: opening, stockAfter: opening, note: "Opening stock", byEmpno: w.empno } } } : {}),
        },
    });
    res.status(201).json({ success: true, data: c });
}));

router.delete("/asset-register/consumables/:id", ...guard, run(async (req, res, w) => {
    if (!w.manage) return no(res, "Only someone who manages assets can remove items.");
    await prisma.consumable.update({ where: { id: String(req.params.id) }, data: { deletedAt: new Date() } });
    res.json({ success: true });
}));

router.post("/asset-register/consumables/:id/move", ...guard, run(async (req, res, w) => {
    const c = await prisma.consumable.findFirst({ where: { id: String(req.params.id), deletedAt: null } });
    if (!c) return res.status(404).json({ success: false, message: "We couldn't find item. It may have been moved or removed." });
    if (!(w.manage || (w.head && same(w.department, c.department)))) return no(res);
    const type = String(req.body?.type ?? "");
    const q = Number(req.body?.quantity);
    if (!["IN", "OUT", "COUNT"].includes(type) || !Number.isFinite(q) || q < 0 || (type !== "COUNT" && q === 0)) throw new S.AssetError("Enter the quantity.");
    if (type === "IN" && !w.manage) return no(res, "Only someone who manages assets can add stock.");
    // Stock used on a machine is noted against it, so the machine's page shows what it consumed.
    const usedOn = type === "OUT" && req.body?.assetId ? await find(String(req.body.assetId)) : null;
    if (usedOn && !(await P.maySeeAsset(w, usedOn))) return no(res, "That asset belongs to another department.");
    const after = await prisma.$transaction(async (tx) => {
        // Taken in one statement, so two people issuing at once cannot both use the same stock.
        if (type === "OUT") {
            const n = await tx.consumable.updateMany({ where: { id: c.id, stock: { gte: q } }, data: { stock: { decrement: q } } });
            if (!n.count) throw new S.AssetError(`Only ${c.stock} ${c.unit} in stock.`);
        } else {
            await tx.consumable.update({ where: { id: c.id }, data: { stock: type === "IN" ? { increment: q } : q } });
        }
        const row = await tx.consumable.findUniqueOrThrow({ where: { id: c.id } });
        await tx.consumableMove.create({ data: { consumableId: c.id, type, quantity: q, stockAfter: row.stock, department: String(req.body?.department ?? "").trim() || c.department, note: String(req.body?.note ?? "").trim().slice(0, 300) || null, cost: Number(req.body?.cost) > 0 ? Number(req.body.cost) : null, byEmpno: w.empno, assetId: usedOn?.id ?? null } });
        return row;
    });
    if (after.stock <= after.reorderLevel && c.stock > c.reorderLevel) await S.tell(await S.assetManagers(), "asset_stock_low", `Running low: ${c.name}`, `${after.stock} ${c.unit} left.`, c.id, `stock-low:${c.id}:${Date.now()}`);
    res.status(201).json({ success: true, data: after });
}));

export default router;
