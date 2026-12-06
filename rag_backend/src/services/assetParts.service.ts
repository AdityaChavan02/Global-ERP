import { Asset } from "@prisma/client";
import prisma from "../prisma/client";

/** Who is asking, as the Assets module of Access & Roles sees them. */
export interface Who { empno: string; manage: boolean; all: boolean; senior: boolean; dept: boolean; head: boolean; department: string | null }
export const same = (a?: string | null, b?: string | null) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();
export const maySee = (w: Who, a: { department: string | null; assignedTo: string | null }) => w.all || (w.dept && same(w.department, a.department)) || (!!w.empno && a.assignedTo === w.empno);
/** Costs and invoices: whoever manages assets, senior management, and the head of the asset's department. */
export const maySeeMoney = (w: Who, a: { department: string | null }) => w.manage || w.senior || (w.head && same(w.department, a.department));
/** Recording work done on a machine: whoever manages assets, or the head of its department. */
export const mayWork = (w: Who, a: { department: string | null }) => w.manage || (w.head && same(w.department, a.department));

/** Events whose cost is money spent keeping a machine running. */
export const SPEND = ["MAINTENANCE", "REPAIR", "PART_FITTED"];
export const MAX_DEPTH = 5;

type Node = { id: string; parentId: string | null };

/** The outermost asset something sits in, from an already loaded list. */
export function topOf<T extends Node>(a: T, byId: Map<string, T>): T {
    let top = a;
    for (let i = 0; i < MAX_DEPTH && top.parentId && byId.has(top.parentId); i++) top = byId.get(top.parentId)!;
    return top;
}

/** Everything inside an asset, from an already loaded list of parts. */
export function descendants<T extends Node>(id: string, all: T[]): T[] {
    const out: T[] = [];
    const seen = new Set([id]);
    for (let i = 0; i < out.length + 1; i++) {
        const at = i === 0 ? id : out[i - 1].id;
        for (const x of all) if (x.parentId === at && !seen.has(x.id)) { seen.add(x.id); out.push(x); }
    }
    return out;
}

export async function rootOf(a: Asset): Promise<Asset> {
    let top = a;
    for (let i = 0; i < MAX_DEPTH && top.parentId; i++) {
        const up = await prisma.asset.findFirst({ where: { id: top.parentId, deletedAt: null } });
        if (!up) break;
        top = up;
    }
    return top;
}

export const allParts = async () => prisma.asset.findMany({ where: { deletedAt: null, parentId: { not: null } }, orderBy: { name: "asc" } });

/** A part is visible to whoever may see the machine it is in. */
export const maySeeAsset = async (w: Who, a: Asset) => maySee(w, await rootOf(a));

/** Parts are where their machine is: copy its department down. */
export async function followParent(id: string): Promise<void> {
    const a = await prisma.asset.findUnique({ where: { id } });
    if (!a) return;
    const inside = descendants(a.id, await allParts());
    if (inside.length) await prisma.asset.updateMany({ where: { id: { in: inside.map((x) => x.id) } }, data: { department: a.department } });
}

/** What a critical machine still lacks to be ready for a failure. */
export function readinessGaps(a: Pick<Asset, "criticality" | "spareOnHand" | "leadTimeDays" | "servicePhone" | "serviceContact" | "standby">): string[] {
    if (a.criticality !== "A") return [];
    const gaps: string[] = [];
    if (!a.spareOnHand && !a.leadTimeDays) gaps.push("No spare on the shelf and no delivery time known");
    if (!a.servicePhone && !a.serviceContact) gaps.push("No service contact");
    if (!a.standby) gaps.push("No standby plan");
    return gaps;
}

/** Indian financial year start (1 April) for a given day. */
export const yearStart = (day: string) => `${Number(day.slice(5, 7)) >= 4 ? day.slice(0, 4) : Number(day.slice(0, 4)) - 1}-04-01`;

/**
 * Time stopped and how often it fails.
 * ponytail: mean time between failures is calendar time between reported stops, not running hours; add a running-hours
 * meter when a plant wants it measured that way.
 */
export function downtime(rows: { stoppedAt: Date; restoredAt: Date | null; stoppedWork: boolean }[], now = new Date()) {
    const since = now.getTime() - 365 * 86_400_000;
    const recent = rows.filter((r) => (r.restoredAt ?? now).getTime() >= since);
    const hours = recent.filter((r) => r.stoppedWork).reduce((s, r) => s + ((r.restoredAt ?? now).getTime() - Math.max(since, r.stoppedAt.getTime())) / 3_600_000, 0);
    const starts = recent.map((r) => r.stoppedAt.getTime()).sort((a, b) => a - b);
    const between = starts.length > 1 ? (starts[starts.length - 1] - starts[0]) / (starts.length - 1) / 86_400_000 : null;
    return { count: recent.length, hours: Math.round(hours * 10) / 10, daysBetween: between === null ? null : Math.round(between) };
}

/**
 * Replacing is worth looking at once a year of repairs costs more than half of a new one.
 * ponytail: a fixed one-half rule of thumb; make it a policy setting if finance wants another line.
 */
export const replaceWorthALook = (repairsLastYear: number, replacement: number | null) => !!replacement && repairsLastYear > replacement / 2;
