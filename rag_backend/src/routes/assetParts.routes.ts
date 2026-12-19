import { Router, Response } from "express";
import fs from "fs";
import path from "path";
import { Asset, Role } from "@prisma/client";
import prisma from "../prisma/client";
import { HrmsRequest } from "../middleware/rbac";
import { uploadDocumentMiddleware } from "../middleware/documentUpload";
import { uploadToStorage, resolveInside, LOCAL_STORAGE_ROOT, documentsBucket } from "../config/supabase-storage";
import { openFile } from "../config/fileVault";
import * as S from "../services/assetRegister.service";
import * as P from "../services/assetParts.service";
import { guard, run, no, audit, find, names, mayLook } from "./assetRegister.routes";

/**
 * What is inside a machine (or a PC), what broke, what it has cost and the papers for it. Who may do what follows the
 * asset register: a part is seen by whoever may see the machine it is in.
 */
const router = Router();

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const str = (v: unknown, max = 500) => String(v ?? "").trim().slice(0, max) || null;
const amount = (v: unknown) => {
    if (v === "" || v === null || v === undefined) return null;
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) throw new S.AssetError("Amounts need to be zero or more.");
    return n;
};
const when = (v: unknown, what: string) => {
    const d = new Date(String(v ?? ""));
    if (Number.isNaN(d.getTime()) || d.getTime() > Date.now() + 5 * 60_000) throw new S.AssetError(`Choose when ${what} (not in the future).`);
    return d;
};
const missing = (res: Response) => res.status(404).json({ success: false, message: "Asset not found." });

/** Spares in the store with the same name as something in this machine. */
async function sparesFor(namesInside: string[]) {
    if (!namesInside.length) return [];
    return prisma.asset.findMany({
        where: { deletedAt: null, placement: "IN_STORE", parentId: null, status: "HEALTHY", name: { in: namesInside, mode: "insensitive" } },
        select: { id: true, code: true, name: true },
    });
}

/** The machine page: parts, breakdowns, money, papers and what is not ready. */
router.get("/asset-register/items/:id/machine", ...guard, run(async (req, res, w) => {
    const a = await find(String(req.params.id));
    if (!a) return missing(res);
    const root = await P.rootOf(a);
    if (!P.maySee(w, root)) return no(res, "This asset belongs to another department.");
    const inside = P.descendants(a.id, await P.allParts());
    const ids = [a.id, ...inside.map((x) => x.id)];
    const money = P.maySeeMoney(w, root);
    const [breakdowns, files, events, used] = await Promise.all([
        prisma.assetBreakdown.findMany({ where: { assetId: { in: ids } }, orderBy: { stoppedAt: "desc" }, take: 100 }),
        money ? prisma.assetFile.findMany({ where: { assetId: { in: ids }, deletedAt: null }, orderBy: { createdAt: "desc" } }) : [],
        prisma.assetEvent.findMany({ where: { type: { in: P.SPEND }, cost: { not: null }, OR: [{ assetId: { in: ids } }, { machineId: a.id }] }, orderBy: { createdAt: "desc" } }),
        prisma.consumableMove.findMany({ where: { assetId: { in: ids }, type: "OUT" }, orderBy: { createdAt: "desc" }, take: 50, include: { consumable: { select: { name: true, unit: true, unitCost: true } } } }),
    ]);
    const nameOf = new Map([a, ...inside].map((x) => [x.id, x.name]));
    // The whole life of this asset and of everything fitted in it, newest first, and the parts that were taken out for good.
    const lifeEvents = await prisma.assetEvent.findMany({ where: { OR: [{ assetId: { in: ids } }, { machineId: a.id }] }, orderBy: { createdAt: "desc" }, take: 300 });
    const outNotes = await prisma.assetEvent.findMany({ where: { type: "PART_REMOVED", assetId: { not: a.id }, OR: ids.map((id) => ({ note: { contains: `(${[a, ...inside].find((x) => x.id === id)!.code})` } })) }, orderBy: { createdAt: "desc" }, take: 100 });
    const retiredAssets = outNotes.length ? await prisma.asset.findMany({ where: { id: { in: [...new Set(outNotes.map((e) => e.assetId))] }, deletedAt: null }, include: { files: { where: { deletedAt: null }, select: { id: true } } } }) : [];
    const by = await names([...breakdowns.flatMap((b) => [b.reportedBy, b.closedBy]), ...lifeEvents.map((e) => e.byEmpno)]);
    const today = S.today();
    const eventDay = (e: { doneOn: string | null; createdAt: Date }) => e.doneOn ?? e.createdAt.toISOString().slice(0, 10);
    const sum = (rows: { cost: number | null }[]) => rows.reduce((s, e) => s + (e.cost ?? 0), 0);
    const lastYear = sum(events.filter((e) => eventDay(e) >= S.addDays(today, -365)));
    const replacement = a.replacementCost ?? a.purchaseCost;
    const coming = money ? (await S.forecast(12)).filter((l) => ids.includes(l.assetId)) : [];
    const parent = a.parentId ? await prisma.asset.findUnique({ where: { id: a.parentId }, select: { id: true, name: true, code: true } }) : null;
    res.json({
        success: true,
        parent,
        may: { work: P.mayWork(w, root), money },
        parts: inside.map((x) => ({
            id: x.id, parentId: x.parentId, code: x.code, name: x.name, category: x.category, status: x.status, criticality: x.criticality,
            warrantyUntil: x.warrantyUntil, serial: (x.details as Record<string, string>)?.["Serial number"] ?? null,
            purchaseCost: money ? x.purchaseCost : null, gaps: P.readinessGaps(x),
        })),
        history: lifeEvents.map((e) => ({ id: e.id, type: e.type, assetId: e.assetId, assetName: nameOf.get(e.assetId) ?? "", doneOn: e.doneOn, cost: money ? e.cost : null, performedBy: e.performedBy, note: e.note, byName: e.byEmpno ? by.get(e.byEmpno) ?? e.byEmpno : null, createdAt: e.createdAt })),
        // What each part inside has cost and how often it has stopped: one line per part, for the page's collapsible list.
        partStats: inside.map((x) => {
            const own = breakdowns.filter((b) => b.assetId === x.id);
            const spentOn = events.filter((e) => e.assetId === x.id).reduce((t, e) => t + (e.cost ?? 0), 0);
            return {
                id: x.id, vendorName: x.vendorName, purchaseDate: x.purchaseDate, fittedOn: x.issueDate, serial: (x.details as Record<string, string>)?.["Serial number"] ?? null,
                stops: own.length, hoursDown: Math.round(own.reduce((t, b) => t + ((b.restoredAt ?? new Date()).getTime() - b.stoppedAt.getTime()) / 3_600_000, 0) * 10) / 10,
                spent: money ? spentOn : null, invoices: money ? files.filter((f) => f.assetId === x.id).length : 0,
                lastWork: lifeEvents.find((e) => e.assetId === x.id && ["MAINTENANCE", "REPAIR", "FITTED_IN"].includes(e.type))?.doneOn ?? null,
            };
        }),
        retired: retiredAssets.map((r) => {
            const out = outNotes.find((e) => e.assetId === r.id);
            return { id: r.id, code: r.code, name: r.name, vendorName: r.vendorName, purchaseDate: r.purchaseDate, purchaseCost: money ? r.purchaseCost : null, placement: r.placement, removedOn: out?.doneOn ?? null, why: out?.note ?? null, invoices: money ? r.files.length : 0 };
        }),
        monthly: money ? Array.from({ length: 12 }, (_, i) => {
            const month = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 12 + i, 1)).toISOString().slice(0, 7);
            return { month, cost: events.filter((e) => eventDay(e).slice(0, 7) === month).reduce((t, e) => t + (e.cost ?? 0), 0) };
        }) : null,
        breakdowns: breakdowns.map((b) => ({ ...b, cost: money ? b.cost : null, assetName: nameOf.get(b.assetId) ?? "", reportedByName: b.reportedBy ? by.get(b.reportedBy) ?? b.reportedBy : null })),
        downtime: P.downtime(breakdowns),
        gaps: P.readinessGaps(a),
        spares: await sparesFor(inside.map((x) => x.name).concat(a.parentId ? [a.name] : [])),
        files: files.map((f) => ({ id: f.id, assetId: f.assetId, assetName: nameOf.get(f.assetId) ?? "", kind: f.kind, filename: f.filename, amount: f.amount, docDate: f.docDate, note: f.note, createdAt: f.createdAt })),
        used: used.map((m) => ({ id: m.id, name: m.consumable.name, unit: m.consumable.unit, quantity: m.quantity, on: m.createdAt, value: money && m.consumable.unitCost ? Math.round(m.quantity * m.consumable.unitCost) : null })),
        money: money ? {
            price: a.purchaseCost,
            partsInside: inside.reduce((s, x) => s + (x.purchaseCost ?? 0), 0),
            spent: sum(events),
            thisYear: sum(events.filter((e) => eventDay(e) >= P.yearStart(today))),
            lastYear,
            next12: coming.reduce((s, l) => s + l.cost, 0),
            coming,
            invoiced: files.reduce((s, f) => s + (f.amount ?? 0), 0),
            replacement,
            replaceWorthALook: P.replaceWorthALook(lastYear, replacement),
        } : null,
    });
}));

/** Parts that could be fitted: loose, not with a person and not scrapped. */
router.get("/asset-register/loose-parts", ...guard, run(async (_req, res, w) => {
    if (!(w.manage || w.head)) return no(res);
    const rows = await prisma.asset.findMany({
        where: { deletedAt: null, parentId: null, assignedTo: null, placement: { not: "SCRAPPED" }, parts: { none: {} } },
        select: { id: true, code: true, name: true, department: true, category: true, placement: true }, orderBy: { name: "asc" },
    });
    res.json({ success: true, data: rows.filter((r) => w.manage || !r.department || P.same(r.department, w.department)) });
}));

/** One action for fitting, taking out and replacing a part. Both histories are written. */
router.post("/asset-register/items/:id/parts", ...guard, run(async (req, res, w) => {
    const machine = await find(String(req.params.id));
    if (!machine) return missing(res);
    const root = await P.rootOf(machine);
    if (!P.mayWork(w, root)) return no(res, "Only the department head or someone who manages assets can change parts.");
    const b = req.body ?? {};
    const doneOn = DAY.test(String(b.doneOn ?? "")) && String(b.doneOn) <= S.today() ? String(b.doneOn) : S.today();
    const spent = amount(b.spent);
    const note = str(b.note);

    const out = b.removeId ? await prisma.asset.findFirst({ where: { id: String(b.removeId), parentId: machine.id, deletedAt: null } }) : null;
    if (b.removeId && !out) throw new S.AssetError("That part is not inside this asset.");
    const fate = ({ STORE: "IN_STORE", REPAIR: "IN_REPAIR", SCRAP: "SCRAPPED" } as Record<string, string>)[String(b.fate ?? "")];
    if (out && !fate) throw new S.AssetError("Say where the old part goes.");

    let incoming: Asset | null = null;
    if (b.addId) {
        incoming = await prisma.asset.findFirst({ where: { id: String(b.addId), parentId: null, assignedTo: null, deletedAt: null, placement: { not: "SCRAPPED" }, parts: { none: {} } } });
        if (!incoming || incoming.id === machine.id || incoming.id === root.id) throw new S.AssetError("That part can't yet be fitted here.");
        if (!w.manage && incoming.department && !P.same(incoming.department, w.department)) return no(res, "That part belongs to another department.");
    }
    const fresh = !incoming && b.add && typeof b.add === "object" ? S.assetInput(b.add as Record<string, unknown>) : null;
    if (fresh && !fresh.name) throw new S.AssetError("Name the new part.");
    if (!out && !incoming && !fresh) throw new S.AssetError("Choose a part to fit or take out.");
    if (incoming || fresh) {
        let depth = 1;
        for (let up: Asset | null = machine; up?.parentId; up = await prisma.asset.findUnique({ where: { id: up.parentId } })) depth++;
        if (depth >= P.MAX_DEPTH) throw new S.AssetError("Parts can't yet be nested any deeper.");
    }
    const code = fresh ? await S.nextCode() : null;

    const added = await prisma.$transaction(async (tx) => {
        if (out) {
            await tx.asset.update({
                where: { id: out.id },
                data: {
                    parentId: null, placement: fate, status: fate === "IN_STORE" ? out.status : "NOT_HEALTHY",
                    events: { create: { type: "PART_REMOVED", doneOn, byEmpno: w.empno, note: `Taken out of ${machine.name} (${machine.code})${note ? `: ${note}` : ""}` } },
                },
            });
        }
        let part: Asset | null = null;
        const fitted = { type: "FITTED_IN", doneOn, byEmpno: w.empno, note: `Fitted in ${machine.name} (${machine.code})` };
        if (incoming) part = await tx.asset.update({ where: { id: incoming.id }, data: { parentId: machine.id, placement: "IN_USE", department: root.department, issueDate: doneOn, events: { create: fitted } } });
        else if (fresh) part = await tx.asset.create({ data: { ...(fresh as { name: string }), category: (fresh.category as string) || "COMPONENT", status: "HEALTHY", code: code!, parentId: machine.id, department: root.department, issueDate: doneOn, createdBy: w.empno, events: { create: [{ type: "CREATED", byEmpno: w.empno }, fitted] } } });
        await tx.assetEvent.create({
            data: {
                assetId: machine.id, machineId: root.id, type: part ? "PART_FITTED" : "PART_REMOVED", doneOn, cost: part ? spent : null, performedBy: str(b.performedBy, 120), byEmpno: w.empno,
                note: [part ? `Fitted ${part.name} (${part.code})` : "", out ? `took out ${out.name} (${out.code}) to ${fate === "IN_STORE" ? "store" : fate === "IN_REPAIR" ? "repair" : "scrap"}` : "", note ?? ""].filter(Boolean).join("; "),
            },
        });
        return part;
    });
    await audit(req, "Changed parts of an asset", machine.id, { fitted: added?.code ?? null, removed: out?.code ?? null, fate: out ? fate : null, spent });
    res.status(201).json({ success: true, partId: added?.id ?? null });
}));

/** A loose part back from repair, or written off. */
router.post("/asset-register/items/:id/placement", ...guard, run(async (req, res, w) => {
    if (!w.manage) return no(res, "Only someone who manages assets can do this.");
    const a = await find(String(req.params.id));
    if (!a) return missing(res);
    const placement = String(req.body?.placement ?? "");
    if (a.parentId || a.assignedTo) throw new S.AssetError("Take it out or take it back first.");
    if (!["IN_USE", "IN_STORE", "IN_REPAIR", "SCRAPPED"].includes(placement)) throw new S.AssetError("Choose where it is.");
    await prisma.asset.update({
        where: { id: a.id },
        data: { placement, status: placement === "IN_STORE" || placement === "IN_USE" ? "HEALTHY" : "NOT_HEALTHY", events: { create: { type: "MOVED", byEmpno: w.empno, note: `${placement}${req.body?.note ? `: ${str(req.body.note)}` : ""}` } } },
    });
    await audit(req, "Moved an asset", a.id, { placement });
    res.json({ success: true });
}));

/** Anyone who can see the asset may say it stopped. The answer carries what is needed in the first ten minutes. */
router.post("/asset-register/items/:id/breakdowns", ...guard, run(async (req, res, w) => {
    const a = await find(String(req.params.id));
    if (!a) return missing(res);
    const root = await P.rootOf(a);
    if (!P.maySee(w, root)) return missing(res);
    const problem = str(req.body?.problem);
    if (!problem) throw new S.AssetError("Say what is not quite right.");
    if (await prisma.assetBreakdown.findFirst({ where: { assetId: a.id, restoredAt: null } })) throw new S.AssetError("A breakdown is already open for this.");
    const stoppedAt = req.body?.stoppedAt ? when(req.body.stoppedAt, "it stopped") : new Date();
    const stoppedWork = req.body?.stoppedWork !== false;
    const row = await prisma.assetBreakdown.create({ data: { assetId: a.id, problem, stoppedAt, stoppedWork, reportedBy: w.empno } });
    await prisma.asset.update({ where: { id: a.id }, data: { status: "NOT_HEALTHY", events: { create: { type: "BREAKDOWN", note: problem, byEmpno: w.empno } } } });
    const inside = P.descendants(a.id, await P.allParts());
    const spares = await sparesFor([a.name, ...inside.map((x) => x.name)]);
    const critical = a.criticality === "A" || root.criticality === "A";
    const directors = critical ? await prisma.user.findMany({ where: { role: { in: [Role.MANAGEMENT, Role.DIRECTOR] } }, select: { employee_id: true } }) : [];
    const to = [...(await S.assetManagers()), ...(await S.departmentHeadsOf(root.department)), ...directors.map((d) => d.employee_id)].filter((x) => x !== w.empno);
    const contact = [a.serviceContact ?? root.serviceContact, a.servicePhone ?? root.servicePhone].filter(Boolean).join(" ");
    await S.tell(to, "asset_breakdown", `Breakdown${critical ? " (critical)" : ""}: ${a.name}`, `${a.code}. ${problem}.${spares.length ? ` ${spares.length} spare(s) in store.` : ""}${contact ? ` Service: ${contact}.` : ""}`, a.id, `breakdown:${row.id}`, true);
    await audit(req, "Reported a breakdown", a.id, { problem, stoppedAt });
    res.status(201).json({
        success: true,
        emergency: { spares, contact: contact || null, vendor: [a.vendorName ?? root.vendorName, a.vendorContact ?? root.vendorContact].filter(Boolean).join(" ") || null, warrantyUntil: a.warrantyUntil ?? root.warrantyUntil, standby: a.standby ?? root.standby, leadTimeDays: a.leadTimeDays ?? root.leadTimeDays },
    });
}));

router.post("/asset-register/breakdowns/:id/close", ...guard, run(async (req, res, w) => {
    const b = await prisma.assetBreakdown.findUnique({ where: { id: String(req.params.id) } });
    const a = b ? await find(b.assetId) : null;
    if (!b || !a) return res.status(404).json({ success: false, message: "We couldn't find breakdown. It may have been moved or removed." });
    const root = await P.rootOf(a);
    if (!P.mayWork(w, root)) return no(res, "Only the department head or someone who manages assets can close a breakdown.");
    if (b.restoredAt) throw new S.AssetError("This breakdown is already closed.");
    const restoredAt = when(req.body?.restoredAt, "it was running again");
    if (restoredAt < b.stoppedAt) throw new S.AssetError("It can't yet be running again before it stopped.");
    const cause = str(req.body?.cause);
    const action = str(req.body?.action);
    if (!action) throw new S.AssetError("Say what was done.");
    const cost = amount(req.body?.cost);
    const performedBy = str(req.body?.performedBy, 120);
    await prisma.$transaction(async (tx) => {
        // Closed once, even if two people press save together.
        const n = await tx.assetBreakdown.updateMany({ where: { id: b.id, restoredAt: null }, data: { restoredAt, cause, action, cost, performedBy, closedBy: w.empno } });
        if (!n.count) throw new S.AssetError("This breakdown is already closed.");
        await tx.asset.update({ where: { id: a.id }, data: { status: "HEALTHY", events: { create: { type: "REPAIR", machineId: root.id, doneOn: restoredAt.toLocaleDateString("en-CA"), cost, performedBy, byEmpno: w.empno, note: [cause, action].filter(Boolean).join(" · ") } } } });
    });
    await audit(req, "Closed a breakdown", a.id, { restoredAt, cost });
    res.json({ success: true });
}));

const KINDS = ["INVOICE", "WARRANTY", "PHOTO", "MANUAL", "OTHER"];

router.post("/asset-register/items/:id/files", ...guard, uploadDocumentMiddleware, run(async (req, res, w) => {
    const a = await find(String(req.params.id));
    if (!a) return missing(res);
    if (!P.mayWork(w, await P.rootOf(a))) return no(res, "Only the department head or someone who manages assets can attach papers.");
    const file = (req as HrmsRequest & { file?: Express.Multer.File }).file;
    if (!file) throw new S.AssetError("Choose a file.");
    if (file.size > 10 * 1024 * 1024) throw new S.AssetError("Files up to 10 MB are accepted.");
    const kind = KINDS.includes(String(req.body?.kind)) ? String(req.body.kind) : "INVOICE";
    const cost = amount(req.body?.amount);
    const stored = await uploadToStorage(file.buffer, file.originalname, file.mimetype, `asset-files/${a.id}`);
    const row = await prisma.assetFile.create({ data: { assetId: a.id, kind, filename: file.originalname.slice(0, 160), storagePath: stored.storagePath, mimeType: file.mimetype, size: file.size, amount: cost, docDate: DAY.test(String(req.body?.docDate ?? "")) ? String(req.body.docDate) : null, note: str(req.body?.note, 300), uploadedBy: w.empno } });
    await audit(req, "Attached a paper to an asset", a.id, { kind, filename: row.filename, amount: cost });
    res.status(201).json({ success: true, id: row.id });
}));

router.get("/asset-register/files/:id", ...guard, run(async (req, res, w) => {
    const f = await prisma.assetFile.findFirst({ where: { id: String(req.params.id), deletedAt: null } });
    const a = f ? await find(f.assetId) : null;
    const root = a ? await P.rootOf(a) : null;
    if (!f || !root || !P.maySee(w, root) || !P.maySeeMoney(w, root)) return res.status(404).json({ success: false, message: "We couldn't find file. It may have been moved or removed." });
    const on = resolveInside(path.join(LOCAL_STORAGE_ROOT, documentsBucket), f.storagePath);
    if (!fs.existsSync(on)) return res.status(404).json({ success: false, message: "We couldn't find file. It may have been moved or removed." });
    res.type(path.extname(f.filename) || "application/octet-stream");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("Content-Disposition", `inline; filename="${f.filename.replace(/[^A-Za-z0-9._ -]/g, "_")}"`);
    res.send(openFile(fs.readFileSync(on)));
}));

/** Taken off the page; the file and the record of who added it stay. */
router.delete("/asset-register/files/:id", ...guard, run(async (req, res, w) => {
    if (!w.manage) return no(res, "Only someone who manages assets can remove papers.");
    const n = await prisma.assetFile.updateMany({ where: { id: String(req.params.id), deletedAt: null }, data: { deletedAt: new Date() } });
    if (!n.count) return res.status(404).json({ success: false, message: "We couldn't find file. It may have been moved or removed." });
    await audit(req, "Removed a paper from an asset", String(req.params.id));
    res.json({ success: true });
}));

/** The plant head's screen: only what needs a decision or an action, and the money coming up month by month. */
router.get("/asset-register/attention", ...guard, run(async (_req, res, w) => {
    if (!(w.all || w.dept)) return no(res);
    const assets = await prisma.asset.findMany({ where: { deletedAt: null }, include: { breakdowns: true, events: { where: { type: { in: P.SPEND }, cost: { not: null } } } } });
    const byId = new Map(assets.map((a) => [a.id, a]));
    const seen = assets.filter((a) => P.maySee(w, P.topOf(a, byId)));
    const today = S.today();
    const soon = S.addDays(today, 60);
    const brief = (a: (typeof seen)[number]) => {
        const top = P.topOf(a, byId);
        return { id: a.id, code: a.code, name: a.name, department: a.department, criticality: a.criticality ?? top.criticality, inside: top.id === a.id ? null : top.name };
    };
    const money = w.manage || w.senior || w.head;
    const yearAgo = S.addDays(today, -365);
    const replace = money ? seen.filter((a) => !a.parentId).flatMap((a) => {
        const family = [a, ...P.descendants(a.id, seen)];
        const spent = seen.flatMap((x) => x.events).filter((e) => (family.some((f) => f.id === e.assetId) || e.machineId === a.id) && (e.doneOn ?? "") >= yearAgo).reduce((s, e) => s + (e.cost ?? 0), 0);
        const replacement = a.replacementCost ?? a.purchaseCost;
        return P.replaceWorthALook(spent, replacement) ? [{ ...brief(a), spent, replacement }] : [];
    }) : [];
    const ids = new Set(seen.map((a) => a.id));
    const coming = money ? (await S.forecast(12)).filter((l) => ids.has(l.assetId)) : [];
    const months = Array.from({ length: 12 }, (_, i) => {
        const d = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1 + i, 1)).toISOString().slice(0, 7);
        // Anything overdue is money still to be spent, so it sits in the current month.
        const lines = coming.filter((l) => (l.dueOn.slice(0, 7) < today.slice(0, 7) ? i === 0 : l.dueOn.slice(0, 7) === d));
        return { month: d, maintenance: lines.filter((l) => l.kind === "MAINTENANCE").reduce((s, l) => s + l.cost, 0), replacement: lines.filter((l) => l.kind === "REPLACEMENT").reduce((s, l) => s + l.cost, 0) };
    });
    const low = (await S.consumableList()).filter((c) => c.low && (w.all || P.same(c.department, w.department)));
    res.json({
        success: true,
        down: seen.flatMap((a) => a.breakdowns.filter((b) => !b.restoredAt).map((b) => ({ ...brief(a), problem: b.problem, since: b.stoppedAt, stoppedWork: b.stoppedWork }))).sort((x, y) => (x.criticality ?? "Z").localeCompare(y.criticality ?? "Z")),
        unready: seen.flatMap((a) => { const gaps = P.readinessGaps(a); return gaps.length ? [{ ...brief(a), gaps }] : []; }),
        overdue: seen.filter((a) => a.nextMaintenanceOn && a.nextMaintenanceOn < today && a.placement !== "SCRAPPED").map((a) => ({ ...brief(a), dueOn: a.nextMaintenanceOn })),
        warranty: seen.filter((a) => a.warrantyUntil && a.warrantyUntil >= today && a.warrantyUntil <= soon).map((a) => ({ ...brief(a), until: a.warrantyUntil })),
        replace,
        low: low.map((c) => ({ id: c.id, name: c.name, stock: c.stock, unit: c.unit })),
        months: money ? months : null,
    });
}));

/** The Asset Master: one line for each asset with who looks after it, its condition and how long it has been down. */
router.get("/asset-register/master", ...guard, run(async (_req, res, w) => {
    if (!mayLook(w)) return no(res);
    const rows = await prisma.asset.findMany({ where: { deletedAt: null }, orderBy: { code: "asc" } });
    const byId = new Map(rows.map((a) => [a.id, a]));
    const seen = rows.filter((a) => P.maySee(w, P.topOf(a, byId)));
    const ids = seen.map((a) => a.id);
    const [open, spend] = await Promise.all([
        prisma.assetBreakdown.findMany({ where: { assetId: { in: ids }, restoredAt: null }, select: { assetId: true, stoppedAt: true, problem: true, stoppedWork: true }, orderBy: { stoppedAt: "asc" } }),
        prisma.assetEvent.findMany({ where: { type: { in: P.SPEND }, cost: { not: null }, OR: [{ assetId: { in: ids } }, { machineId: { in: ids } }] }, select: { assetId: true, machineId: true, cost: true, doneOn: true, createdAt: true } }),
    ]);
    const who = await names(seen.flatMap((a) => [a.inchargeEmpno, a.assignedTo]));
    const year = P.yearStart(S.today());
    const dayOf = (e: { doneOn: string | null; createdAt: Date }) => e.doneOn ?? e.createdAt.toISOString().slice(0, 10);
    // An asset is down if it, or something fitted in it, has stopped.
    const family = (a: Asset) => [a.id, ...P.descendants(a.id, seen).map((x) => x.id)];
    const data = seen.map((a) => {
        const fam = new Set(family(a));
        const stops = open.filter((b) => fam.has(b.assetId) && b.stoppedWork);
        const first = stops[0];
        const money = P.maySeeMoney(w, P.topOf(a, byId));
        const mine = spend.filter((e) => e.assetId === a.id || e.machineId === a.id);
        const holder = a.inchargeEmpno ?? a.assignedTo;
        return {
            id: a.id, code: a.code, name: a.name, category: a.category, department: a.department, parentId: a.parentId, placement: a.placement, criticality: a.criticality,
            status: a.status, assignedTo: a.assignedTo, assignedName: a.assignedTo ? who.get(a.assignedTo) ?? a.assignedTo : null,
            incharge: holder ? { empno: holder, name: who.get(holder) ?? holder, explicit: !!a.inchargeEmpno } : null,
            downSince: first?.stoppedAt ?? null, downWhat: first ? (first.assetId === a.id ? first.problem : `${byId.get(first.assetId)?.name ?? "A part"}: ${first.problem}`) : null,
            lastMaintenanceOn: a.lastMaintenanceOn, nextMaintenanceOn: a.nextMaintenanceOn, warrantyUntil: a.warrantyUntil, purchaseDate: a.purchaseDate, vendorName: a.vendorName,
            parts: rows.filter((x) => x.parentId === a.id).length,
            purchaseCost: money ? a.purchaseCost : null, spent: money ? mine.reduce((t, e) => t + (e.cost ?? 0), 0) : null, spentYear: money ? mine.filter((e) => dayOf(e) >= year).reduce((t, e) => t + (e.cost ?? 0), 0) : null,
        };
    });
    res.json({ success: true, data, money: w.manage || w.senior || w.head });
}));

/**
 * One simple way to record work on an asset, for whoever looks after it: a manager, the department head, or the person it
 * is with. Say what happened and what state it is in now; the page keeps the rest (down time, schedule, history).
 */
router.post("/asset-register/items/:id/log", ...guard, run(async (req, res, w) => {
    const a = await find(String(req.params.id));
    if (!a) return missing(res);
    const root = await P.rootOf(a);
    const holder = a.assignedTo === w.empno || root.assignedTo === w.empno;
    if (!(P.mayWork(w, root) || holder)) return no(res, "Only the person it is with, the department head or someone who manages assets can log work on it.");
    const what = str(req.body?.what);
    if (!what) throw new S.AssetError("Say what happened or what was done.");
    const outcome = String(req.body?.outcome ?? "DONE");
    if (!["DONE", "UNDER", "DOWN"].includes(outcome)) throw new S.AssetError("Say whether it is running, under maintenance or down.");
    const cost = amount(req.body?.cost);
    if (cost !== null && !holder && !P.maySeeMoney(w, root)) throw new S.AssetError("You can't yet enter costs here.");
    const performedBy = str(req.body?.performedBy, 120);
    const doneOn = DAY.test(String(req.body?.doneOn ?? "")) && String(req.body.doneOn) <= S.today() ? String(req.body.doneOn) : S.today();
    const openOne = await prisma.assetBreakdown.findFirst({ where: { assetId: a.id, restoredAt: null } });
    const machineId = root.id;
    await prisma.$transaction(async (tx) => {
        if (outcome === "DONE") {
            if (openOne) {
                await tx.assetBreakdown.update({ where: { id: openOne.id }, data: { restoredAt: new Date(), action: what, cause: str(req.body?.cause), cost, performedBy, closedBy: w.empno } });
                await tx.asset.update({ where: { id: a.id }, data: { status: "HEALTHY", events: { create: { type: "REPAIR", machineId, doneOn, cost, performedBy, byEmpno: w.empno, note: [str(req.body?.cause), what].filter(Boolean).join(" - ") } } } });
            } else {
                const days = a.maintenanceDays;
                await tx.asset.update({
                    where: { id: a.id },
                    data: { status: "HEALTHY", lastMaintenanceOn: !a.lastMaintenanceOn || doneOn >= a.lastMaintenanceOn ? doneOn : a.lastMaintenanceOn, nextMaintenanceOn: days ? S.addDays(doneOn, days) : a.nextMaintenanceOn, events: { create: { type: "MAINTENANCE", machineId, doneOn, cost, performedBy, byEmpno: w.empno, note: what } } },
                });
            }
        } else {
            if (!openOne) await tx.assetBreakdown.create({ data: { assetId: a.id, problem: what, stoppedAt: new Date(), stoppedWork: true, reportedBy: w.empno } });
            await tx.asset.update({ where: { id: a.id }, data: { status: outcome === "UNDER" ? "UNDER_MAINTENANCE" : "NOT_HEALTHY", events: { create: { type: openOne ? "STATUS" : "BREAKDOWN", machineId, doneOn, cost, performedBy, byEmpno: w.empno, note: `${outcome === "UNDER" ? "Under maintenance" : "Not working"}: ${what}` } } } });
        }
    });
    if (outcome !== "DONE" && !openOne) {
        const critical = a.criticality === "A" || root.criticality === "A";
        const to = [...(await S.assetManagers()), ...(await S.departmentHeadsOf(root.department))].filter((x) => x !== w.empno);
        await S.tell(to, "asset_breakdown", `${outcome === "UNDER" ? "Under maintenance" : "Stopped"}${critical ? " (critical)" : ""}: ${a.name}`, `${a.code}. ${what}`, a.id, `breakdown-log:${a.id}:${Date.now()}`, true);
    }
    await audit(req, "Logged work on an asset", a.id, { outcome, cost });
    res.status(201).json({ success: true });
}));

export default router;
