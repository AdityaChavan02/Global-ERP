import crypto from "crypto";
import prisma from "../prisma/client";
import { NotificationService } from "./notification.service";

/** DSI: Daily Small Improvements. Anyone posts before and after pictures (one or two of each) with what was wrong and what is better. */
export interface DsiPost {
    id: string; employeeId: string; name: string; category: string | null; imageCount: number; title: string; problem: string; improvement: string;
    beforeImages: string[]; afterImages: string[]; createdAt: string; editedAt: string | null; canEdit: boolean; editableUntil: string;
}

export const EDIT_WINDOW_MS = 2 * 60 * 60 * 1000;
const IMAGE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
export const MAX_IMAGE_CHARS = 600_000; // about 450 KB of picture; the screen shrinks pictures well below this

export interface DsiInput { category?: string; title?: string; problem?: string; improvement?: string; beforeImages?: string[]; afterImages?: string[]; beforeImage?: string; afterImage?: string }

/** One or two pictures each; the older single-picture fields still work. */
const pics = (many: string[] | undefined, one: string | undefined): string[] => (many?.length ? many : one ? [one] : []);

export function checkPost(i: DsiInput): string | null {
    if (!i.title?.trim()) return "Give the improvement a short title.";
    if (!i.category?.trim()) return "Choose where this improvement was made: a department, or common area, cultural or other.";
    if (!i.problem?.trim()) return "Describe what was wrong before.";
    if (!i.improvement?.trim()) return "Describe what is better now.";
    for (const list of [pics(i.beforeImages, i.beforeImage), pics(i.afterImages, i.afterImage)]) {
        if (list.length < 1 || list.length > 2) return "Add one or two before pictures and one or two after pictures.";
        for (const img of list) {
            if (typeof img !== "string" || !IMAGE.test(img)) return "Add one or two before pictures and one or two after pictures.";
            if (img.length > MAX_IMAGE_CHARS) return "A picture is too large. Try a smaller one.";
        }
    }
    return null;
}

const clean = (i: DsiInput) => ({
    c: i.category!.trim().slice(0, 60), t: i.title!.trim().slice(0, 120), p: i.problem!.trim().slice(0, 1500), im: i.improvement!.trim().slice(0, 1500),
    b: pics(i.beforeImages, i.beforeImage), a: pics(i.afterImages, i.afterImage),
});

export async function addPost(empNo: string, i: DsiInput): Promise<DsiPost> {
    const id = crypto.randomUUID();
    const { t, p, im, b, a, c } = clean(i);
    await prisma.$executeRaw`insert into hr_dsi_posts (id, employee_id, title, problem, improvement, before_image, after_image, before_image2, after_image2, category) values (${id}, ${empNo}, ${t}, ${p}, ${im}, ${b[0]}, ${a[0]}, ${b[1] ?? null}, ${a[1] ?? null}, ${c})`;
    await tellEveryone(empNo, id, `DSI: ${await nameOf(empNo)} made an improvement`, t, `dsi:${id}`);
    return (await listPosts({ id, viewer: empNo }))[0];
}

export class DsiEditError extends Error {}

/** The author may change a post for two hours after posting. Everyone is told it changed. */
export async function editPost(id: string, empNo: string, i: DsiInput): Promise<DsiPost> {
    const rows = await prisma.$queryRaw<{ employee_id: string; created_at: Date }[]>`select employee_id, created_at from hr_dsi_posts where id = ${id}`;
    if (!rows.length) throw new DsiEditError("That post was not found.");
    if (rows[0].employee_id !== empNo) throw new DsiEditError("Only the person who posted can change it.");
    if (Date.now() - new Date(rows[0].created_at).getTime() > EDIT_WINDOW_MS) throw new DsiEditError("A post can be changed for 2 hours after it is posted. That time is over.");
    const { t, p, im, b, a, c } = clean(i);
    await prisma.$executeRaw`update hr_dsi_posts set category = ${c}, title = ${t}, problem = ${p}, improvement = ${im}, before_image = ${b[0]}, after_image = ${a[0]}, before_image2 = ${b[1] ?? null}, after_image2 = ${a[1] ?? null}, edited_at = now() where id = ${id}`;
    await tellEveryone(empNo, id, `DSI updated: ${await nameOf(empNo)} changed "${t}"`, "The photos or the description were updated.", `dsi-edit:${id}:${Date.now()}`);
    return (await listPosts({ id, viewer: empNo }))[0];
}

async function nameOf(empNo: string): Promise<string> {
    const me = await prisma.employee.findUnique({ where: { EMPNO: empNo }, select: { name: true } });
    return me?.name?.trim() || empNo;
}

// Everyone in the company hears about it, so each person's small wins are seen.
async function tellEveryone(empNo: string, id: string, title: string, body: string, key: string) {
    const people = await prisma.employee.findMany({ where: { status: "ACTIVE", deletedAt: null, EMPNO: { not: empNo } }, select: { EMPNO: true } });
    void Promise.all(people.map((e) => NotificationService.send({
        recipientEmployeeId: e.EMPNO, type: "dsi_posted", title, body, relatedEntityType: "Dsi", relatedEntityId: id, dedupeKey: `${key}:${e.EMPNO}`,
    }).catch(() => null)));
}

const map = (r: any, viewer?: string): DsiPost => {
    const made = new Date(r.created_at).getTime();
    const until = made + EDIT_WINDOW_MS;
    return {
        id: r.id, employeeId: r.employee_id, name: (r.name ?? r.employee_id).trim(), category: r.category ?? null, imageCount: [r.before_image, r.before_image2, r.after_image, r.after_image2].filter(Boolean).length, title: r.title, problem: r.problem, improvement: r.improvement,
        beforeImages: [r.before_image, r.before_image2].filter(Boolean), afterImages: [r.after_image, r.after_image2].filter(Boolean),
        createdAt: new Date(r.created_at).toISOString(), editedAt: r.edited_at ? new Date(r.edited_at).toISOString() : null,
        canEdit: !!viewer && viewer === r.employee_id && Date.now() <= until, editableUntil: new Date(until).toISOString(),
    };
};

/** The places an improvement can be for: every department, plus the things that belong to nobody in particular. */
export async function categories(): Promise<string[]> {
    const d = await prisma.employee.findMany({ where: { deletedAt: null, department: { not: null } }, select: { department: true }, distinct: ["department"], orderBy: { department: "asc" } });
    return [...d.map((x) => x.department as string).filter(Boolean), "Common area (benefits everyone)", "Cultural", "Safety", "Miscellaneous"];
}

export async function listPosts(o: { slim?: boolean; id?: string; empNo?: string; limit?: number; before?: string; viewer?: string } = {}): Promise<DsiPost[]> {
    const limit = Math.min(60, Math.max(1, o.limit ?? 12));
    const rows = await prisma.$queryRaw<any[]>`
        select p.*, e.name from hr_dsi_posts p left join "Employee" e on e."EMPNO" = p.employee_id
        where (${o.id ?? null}::text is null or p.id = ${o.id ?? null})
          and (${o.empNo ?? null}::text is null or p.employee_id = ${o.empNo ?? null})
          and (${o.before ?? null}::timestamp is null or p.created_at < ${o.before ?? null}::timestamp)
        order by p.created_at desc limit ${limit}`;
    // A list shows no pictures (they are heavy); opening one fetches it whole.
    return rows.map((r) => { const p = map(r, o.viewer); return o.slim ? { ...p, beforeImages: [], afterImages: [] } : p; });
}

/** For approvals: how many improvements each person has posted, newest date and a count in the last 90 days. */
export async function summary(): Promise<{ empNo: string; name: string; total: number; last90: number; lastAt: string }[]> {
    const rows = await prisma.$queryRaw<any[]>`
        select p.employee_id, e.name, count(*)::int as total, count(*) filter (where p.created_at > now() - interval '90 days')::int as last90, max(p.created_at) as last_at
        from hr_dsi_posts p left join "Employee" e on e."EMPNO" = p.employee_id group by p.employee_id, e.name order by total desc, last_at desc`;
    return rows.map((r) => ({ empNo: r.employee_id, name: (r.name ?? r.employee_id).trim(), total: r.total, last90: r.last90, lastAt: new Date(r.last_at).toISOString() }));
}
