import prisma from "../prisma/client";
import { NotificationService } from "./notification.service";
import { usersHolding } from "../utils/areaAccess";
import { resolveApproverCandidates } from "./approvalWorkflow.service";
import { ApprovalStage } from "@prisma/client";

/** What is recorded about each kind of asset, besides the fields every asset has. */
export const CATEGORIES: { key: string; label: string; fields: string[] }[] = [
    { key: "COMPUTER", label: "Laptop or PC", fields: ["Processor", "Memory (RAM)", "Storage", "Operating system", "Serial number", "Software installed"] },
    { key: "STORAGE_DRIVE", label: "Hard drive or pen drive", fields: ["Capacity", "Type (HDD, SSD, USB)", "Interface", "Serial number"] },
    { key: "PHONE", label: "Phone or tablet", fields: ["Model", "IMEI", "SIM number", "Serial number"] },
    { key: "PERIPHERAL", label: "Printer, monitor or accessory", fields: ["Make and model", "Serial number", "Connection"] },
    { key: "FURNITURE", label: "Furniture", fields: ["Material", "Size", "Location"] },
    { key: "TOOL", label: "Tool or instrument", fields: ["Make and model", "Range or capacity", "Serial number", "Calibration due on"] },
    { key: "MACHINE", label: "Machine", fields: ["Make and model", "Serial number", "Year made", "Power rating", "Location on floor"] },
    { key: "LARGE_MACHINE", label: "Heavy machine or plant", fields: ["Make and model", "Serial number", "Year made", "Capacity", "Power supply", "Location on floor", "Safety notes", "Oils and parts it uses", "Annual maintenance contract"] },
    { key: "VEHICLE", label: "Vehicle", fields: ["Registration number", "Make and model", "Insurance valid till", "PUC valid till"] },
    { key: "COMPONENT", label: "Part or component", fields: ["Make and model", "Serial number", "Capacity or rating", "Position inside"] },
    { key: "OTHER", label: "Other", fields: ["Description"] },
];
export const STATUSES = ["HEALTHY", "NOT_HEALTHY", "MAINTENANCE_REQUIRED", "UNDER_MAINTENANCE"];

export class AssetError extends Error {}

const DAY = 86_400_000;
export const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
export const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const text = (v: unknown, max = 300) => { const t = String(v ?? "").trim().slice(0, max); return t || null; };
const date = (v: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? "")) && !Number.isNaN(Date.parse(String(v))) ? String(v) : null);
const money = (v: unknown) => { if (v === "" || v === null || v === undefined) return null; const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : null; };

/** The editable fields from a request body. Only what was sent is returned, so an edit changes nothing else. */
export function assetInput(b: Record<string, unknown>) {
    const out: Record<string, unknown> = {};
    const set = (k: string, f: (v: unknown) => unknown) => { if (k in b) out[k] = f(b[k]); };
    for (const k of ["name", "department", "vendorName", "vendorContact", "orderRef", "serviceContact", "servicePhone", "barcode", "inchargeEmpno"]) set(k, (v) => text(v));
    for (const k of ["purchaseDate", "issueDate", "returnDate", "warrantyUntil", "lastMaintenanceOn", "nextMaintenanceOn"]) set(k, date);
    for (const k of ["purchaseCost", "maintenanceCost", "replacementCost", "lifeYears"]) set(k, money);
    set("criticality", (v) => (["A", "B", "C"].includes(String(v)) ? v : null));
    set("standby", (v) => text(v));
    set("spareOnHand", (v) => (v === true || v === "yes" ? true : v === false || v === "no" ? false : null));
    set("leadTimeDays", (v) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 ? n : null; });
    set("maintenanceDays", (v) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 ? n : null; });
    set("category", (v) => (CATEGORIES.some((c) => c.key === v) ? v : "OTHER"));
    set("sourceType", (v) => (["VENDOR", "ONLINE", "OTHER"].includes(String(v)) ? v : "VENDOR"));
    set("status", (v) => (STATUSES.includes(String(v)) ? v : "HEALTHY"));
    if (b.details && typeof b.details === "object" && !Array.isArray(b.details)) {
        out.details = Object.fromEntries(Object.entries(b.details as Record<string, unknown>).slice(0, 40).map(([k, v]) => [k.slice(0, 60), String(v ?? "").slice(0, 500)]).filter(([, v]) => v));
    }
    return out;
}

export async function nextCode(): Promise<string> {
    const rows = await prisma.asset.findMany({ where: { code: { startsWith: "AST-" } }, select: { code: true } });
    const max = rows.reduce((m, r) => Math.max(m, Number(r.code.slice(4)) || 0), 0);
    return `AST-${String(max + 1).padStart(4, "0")}`;
}

/** Equipment issued through the older joining form appears in the same register. Safe to run any number of times. */
export async function mirrorOnboardingAssets(): Promise<void> {
    const old = await prisma.iTAssetDetail.findMany({ include: { assetAssignment: { select: { employeeId: true } } } });
    if (!old.length) return;
    const have = new Set((await prisma.asset.findMany({ where: { legacyId: { not: null } }, select: { legacyId: true } })).map((a) => a.legacyId));
    for (const o of old.filter((x) => !have.has(x.id))) {
        const emp = await prisma.employee.findUnique({ where: { EMPNO: o.assetAssignment.employeeId }, select: { department: true } });
        await prisma.asset.create({
            data: {
                code: await nextCode(), name: o.assetName || "IT asset", category: "COMPUTER", legacyId: o.id, assignedTo: o.assetAssignment.employeeId, department: emp?.department ?? null,
                issueDate: o.dateAssigned ? new Date(o.dateAssigned).toISOString().slice(0, 10) : null,
                details: { "Make and model": o.modelName ?? "", "Serial number": o.serialNumber ?? "", "Joining form tag": o.assetId ?? "" },
                events: { create: { type: "CREATED", note: "From the joining form" } },
            },
        }).catch((e) => console.error("[assets] could not mirror", o.id, e.message));
    }
}

/** Who looks after assets: whoever may change the Assets module for everyone (HR and finance by default). */
export async function assetManagers(): Promise<string[]> {
    return (await usersHolding("assets", "edit")).map((u) => u.employee_id);
}

export async function departmentHeadsOf(department: string | null): Promise<string[]> {
    if (!department) return [];
    const one = await prisma.employee.findFirst({ where: { department: { equals: department, mode: "insensitive" }, status: "ACTIVE" }, select: { EMPNO: true } });
    return one ? resolveApproverCandidates(one.EMPNO, ApprovalStage.MANAGER) : [];
}

export async function tell(ids: string[], type: string, title: string, body: string, assetId: string, key: string, requiresAction = false) {
    for (const id of [...new Set(ids)].filter(Boolean)) {
        await NotificationService.send({ recipientEmployeeId: id, type, title, body, relatedEntityType: "Asset", relatedEntityId: assetId, requiresAction, severity: "info", dedupeKey: `${key}:${id}` }).catch(() => undefined);
    }
}

export interface ForecastLine { assetId: string; code: string; name: string; department: string | null; kind: "MAINTENANCE" | "REPLACEMENT"; dueOn: string; cost: number; overdue: boolean; basis: string }

/**
 * What is likely to be spent in the coming months. This is a forecast from the schedule and past bills, not from
 * sensors: each maintenance that falls in the period, priced at the figure entered or the average of the last three
 * bills; and replacements where the expected life runs out.
 */
export async function forecast(months: number, department?: string | null): Promise<ForecastLine[]> {
    const start = today();
    const end = addDays(start, Math.round(months * 30.44));
    const assets = await prisma.asset.findMany({
        where: { deletedAt: null, ...(department ? { department: { equals: department, mode: "insensitive" } } : {}) },
        include: { events: { where: { type: "MAINTENANCE", cost: { not: null } }, orderBy: { createdAt: "desc" }, take: 3 } },
    });
    const out: ForecastLine[] = [];
    for (const a of assets) {
        const past = a.events.map((e) => e.cost as number);
        const cost = a.maintenanceCost ?? (past.length ? Math.round(past.reduce((s, x) => s + x, 0) / past.length) : 0);
        const basis = a.maintenanceCost != null ? "estimate entered" : past.length ? `average of last ${past.length} bill${past.length > 1 ? "s" : ""}` : "no cost known yet";
        const line = { assetId: a.id, code: a.code, name: a.name, department: a.department };
        if (a.nextMaintenanceOn) {
            let due = a.nextMaintenanceOn;
            let first = true;
            while (due <= end && (first || a.maintenanceDays)) {
                out.push({ ...line, kind: "MAINTENANCE", dueOn: due, cost, overdue: due < start, basis });
                if (!a.maintenanceDays) break;
                // An overdue job is counted once; the cycle then runs from today.
                due = addDays(due < start ? start : due, a.maintenanceDays);
                first = false;
            }
        }
        if (a.purchaseDate && a.lifeYears) {
            const ends = addDays(a.purchaseDate, Math.round(a.lifeYears * 365.25));
            if (ends <= end) out.push({ ...line, kind: "REPLACEMENT", dueOn: ends, cost: a.replacementCost ?? a.purchaseCost ?? 0, overdue: ends < start, basis: a.replacementCost != null ? "replacement estimate" : "original price" });
        }
    }
    return out.sort((x, y) => x.dueOn.localeCompare(y.dueOn));
}

/** Stock on hand, how fast it goes and when it will run out, from the last 90 days of issues. */
export async function consumableList(department?: string | null) {
    const items = await prisma.consumable.findMany({
        where: { deletedAt: null, ...(department ? { department: { equals: department, mode: "insensitive" } } : {}) },
        include: { moves: { where: { createdAt: { gte: new Date(Date.now() - 90 * DAY) } }, orderBy: { createdAt: "desc" } } },
        orderBy: { name: "asc" },
    });
    return items.map(({ moves, ...c }) => {
        const out = moves.filter((m) => m.type === "OUT").reduce((s, m) => s + m.quantity, 0);
        const since = Math.max(7, Math.min(90, Math.ceil((Date.now() - c.createdAt.getTime()) / DAY)));
        const perDay = out / since;
        return { ...c, usedPerMonth: Math.round(perDay * 30 * 100) / 100, daysLeft: perDay > 0 ? Math.floor(c.stock / perDay) : null, low: c.stock <= c.reorderLevel, recent: moves.slice(0, 8) };
    });
}

/** Every morning: say what is due for maintenance within a week, once per due date. */
export async function maintenanceReminders(): Promise<number> {
    const soon = addDays(today(), 7);
    const due = await prisma.asset.findMany({ where: { deletedAt: null, nextMaintenanceOn: { not: null, lte: soon } } });
    if (!due.length) return 0;
    const managers = await assetManagers();
    for (const a of due) {
        const late = a.nextMaintenanceOn! < today();
        await tell([...managers, ...(await departmentHeadsOf(a.department))], "asset_maintenance_due", `${late ? "Maintenance overdue" : "Maintenance due"}: ${a.name}`, `${a.code}, due ${a.nextMaintenanceOn}.${a.serviceContact ? ` Contact: ${a.serviceContact} ${a.servicePhone ?? ""}` : ""}`, a.id, `maint:${a.id}:${a.nextMaintenanceOn}:${late ? "late" : "due"}`);
    }
    return due.length;
}
