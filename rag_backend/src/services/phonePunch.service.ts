import crypto from "crypto";
import prisma from "../prisma/client";
import { PolicyConfigService } from "./policyConfig.service";
import { NotificationService } from "./notification.service";
import { foldEmployeeDay } from "./biometricAttendance.service";
import { usersHolding } from "../utils/areaAccess";

/**
 * Punching in and out from a phone.
 *  - off for the company until an administrator confirms the legal checklist, and off per person until HR enables them;
 *  - face and location are both required, with no consent choice and no location-only option (owner's decision,
 *    compliance register R3, to be confirmed by the owner's lawyer). Each person reads a notice before first use;
 *  - the server stores only an encrypted, irreversible face template, never a photo (the phone sends numbers, not a picture);
 *  - the time is the server's time, the place must be inside one of the person's work sites, and the face must match;
 *  - anything that fails is not recorded: it goes to the department head and HR to decide.
 * Location and face matching can be fooled. They deter casual cheating; they are not proof.
 */

export const CONSENT_VERSION = "2026-11-v2-mandatory";
export const CONSENT_TEXT = [
    "Punching in and out from your phone uses face recognition and your location. Both are required.",
    "What is used: your phone's location at the moment you punch, and a live camera image that your phone turns into a set of numbers (a face template). The picture itself is never sent or stored.",
    "Why: only to record your attendance. It is not used for anything else, is not shared, and is deleted when you leave the company or when phone punch is switched off for you.",
    "Questions or a complaint about this: speak to HR.",
];

const MAX_AGE_MS = 2 * 60_000;

function key(): Buffer {
    const secret = process.env.PHONE_PUNCH_KEY || process.env.JWT_SECRET || "";
    if (process.env.NODE_ENV === "production" && !process.env.PHONE_PUNCH_KEY) throw new Error("PHONE_PUNCH_KEY must be set in production");
    return crypto.createHash("sha256").update("phone-punch|" + secret).digest();
}
export function encryptTemplate(vec: number[]): string {
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv("aes-256-gcm", key(), iv);
    const enc = Buffer.concat([c.update(JSON.stringify(vec.map((n) => Math.round(n * 1e5) / 1e5)), "utf8"), c.final()]);
    return Buffer.concat([iv, c.getAuthTag(), enc]).toString("base64");
}
export function decryptTemplate(b64: string): number[] {
    const raw = Buffer.from(b64, "base64");
    const d = crypto.createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8"));
}

export const isDescriptor = (v: unknown): v is number[] => Array.isArray(v) && v.length === 128 && v.every((n) => typeof n === "number" && Number.isFinite(n) && Math.abs(n) < 10);
export const euclid = (a: number[], b: number[]) => Math.sqrt(a.reduce((s, x, i) => s + (x - b[i]) ** 2, 0));
export function metersBetween(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371000, rad = (d: number) => (d * Math.PI) / 180;
    const dLat = rad(lat2 - lat1), dLon = rad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
}

// A challenge is a short-lived, single-use, signed instruction the phone must complete in front of the camera.
const used = new Map<string, number>();
setInterval(() => { const now = Date.now(); for (const [k, t] of used) if (t < now) used.delete(k); }, 60_000).unref();
const sign = (s: string) => crypto.createHmac("sha256", key()).update(s).digest("hex").slice(0, 32);
export function newChallenge(empno: string) {
    const actions = ["blink", "turn_left", "turn_right"] as const;
    const action = actions[crypto.randomInt(actions.length)];
    const exp = Date.now() + MAX_AGE_MS;
    const nonce = crypto.randomBytes(12).toString("hex");
    const body = `${empno}|${action}|${exp}|${nonce}`;
    return { action, exp, nonce, token: `${body}|${sign(body)}` };
}
export function checkChallenge(empno: string, token: unknown): { ok: boolean; action?: string } {
    if (typeof token !== "string") return { ok: false };
    const parts = token.split("|");
    if (parts.length !== 5) return { ok: false };
    const [e, action, exp, nonce, sig] = parts;
    const body = `${e}|${action}|${exp}|${nonce}`;
    const expected = sign(body);
    const good = sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
    if (!good || e !== empno || Number(exp) < Date.now() || used.has(nonce)) return { ok: false };
    used.set(nonce, Number(exp));
    return { ok: true, action };
}

export async function settings() {
    const [enabled, checklist, threshold, maxAcc] = await Promise.all([
        PolicyConfigService.get<boolean>("attendance.phone_punch.enabled"),
        PolicyConfigService.get<boolean>("attendance.phone_punch.legal_checklist_done"),
        PolicyConfigService.get<number>("attendance.phone_punch.face_threshold"),
        PolicyConfigService.get<number>("attendance.phone_punch.max_accuracy_m"),
    ]);
    return { enabled: !!enabled && !!checklist, switchedOn: !!enabled, checklistDone: !!checklist, threshold: Number(threshold) || 0.5, maxAccuracy: Number(maxAcc) || 100 };
}

export type Profile = { employee_id: string; enabled: boolean; method: string; site_ids: string[]; consent_version: string | null; consent_at: Date | null; refused_at: Date | null; template_enc: string | null; enrolled_at: Date | null };
export async function getProfile(empno: string): Promise<Profile | null> {
    const find = () => prisma.$queryRaw<Profile[]>`select * from hr_phone_profiles where employee_id = ${empno}`;
    const rows = await find();
    if (rows[0]) return rows[0];
    // Phone punch is for everyone (owner's decision, 2026-11-27): a person without a setting yet gets it switched on.
    // HR can still switch one person off, which is remembered.
    const person = empno ? await prisma.employee.findFirst({ where: { EMPNO: empno, deletedAt: null, status: { not: "EXITED" } }, select: { EMPNO: true } }) : null;
    if (!person) return null;
    await prisma.$executeRaw`insert into hr_phone_profiles (employee_id, enabled, method, site_ids, updated_at) values (${empno}, true, 'FACE', ${[] as string[]}, now()) on conflict (employee_id) do nothing`;
    return (await find())[0] ?? null;

}
export type Site = { id: string; name: string; latitude: number; longitude: number; radius_m: number; is_active: boolean };
export async function sitesFor(ids: string[]): Promise<Site[]> {
    // No particular places chosen for the person means any of the company's work sites.
    if (!ids.length) return prisma.$queryRaw<Site[]>`select id, name, latitude, longitude, radius_m, is_active from hr_phone_sites where is_active = true`;
    return prisma.$queryRaw<Site[]>`select id, name, latitude, longitude, radius_m, is_active from hr_phone_sites where id = any(${ids}) and is_active = true`;

}

async function log(empno: string, result: string, f: { reason?: string; siteId?: string | null; distance?: number | null; accuracy?: number | null; face?: number | null; method?: string; ip?: string }) {
    const id = crypto.randomUUID();
    await prisma.$executeRaw`insert into hr_phone_punch_log (id, employee_id, result, reason, site_id, distance_m, accuracy_m, face_distance, method, ip) values (${id}, ${empno}, ${result}, ${f.reason ?? null}, ${f.siteId ?? null}, ${f.distance ?? null}, ${f.accuracy ?? null}, ${f.face ?? null}, ${f.method ?? null}, ${f.ip ?? null})`;
    return id;
}

/** Writes the punch into the same place the office device writes, so pay, lateness and the register treat it the same. */
export async function recordPunch(empno: string, at: Date, how: string, note: string) {
    await prisma.biometricPunch.create({ data: { deviceSerial: "PHONE", deviceUserId: empno, punchAt: at, deviceStatus: null, verifyMode: how, employeeId: empno, rawLine: note } });
    const day = new Date(at); day.setHours(0, 0, 0, 0);
    const prev = new Date(day); prev.setDate(prev.getDate() - 1);
    for (const d of [day, prev]) { try { await foldEmployeeDay(empno, d); } catch (e) { console.error("[phone-punch] fold failed:", e); } }
}

async function flag(empno: string, id: string, reason: string) {
    try {
        const emp = await prisma.employee.findUnique({ where: { EMPNO: empno }, select: { name: true, reportingManagerId: true, department: true } });
        const to = new Set<string>();
        if (emp?.reportingManagerId) to.add(emp.reportingManagerId);
        if (emp?.department) {
            // The department heads: managers whose department is this person's department.
            const heads = await prisma.user.findMany({ where: { role: { in: ["TEAM_LEADER", "SENIOR_MANAGER"] } }, select: { employee_id: true } });
            const same = await prisma.employee.findMany({ where: { EMPNO: { in: heads.map((h) => h.employee_id) }, status: { not: "EXITED" } }, select: { EMPNO: true, department: true } });
            for (const h of same) if (h.department && h.department.toLowerCase() === emp.department.toLowerCase()) to.add(h.EMPNO);
        }
        for (const u of await usersHolding("attendance", "edit")) to.add(u.employee_id);
        to.delete(empno);
        for (const r of to) {
            await NotificationService.send({ recipientEmployeeId: r, type: "phone_punch_review", title: `Phone punch to review: ${emp?.name ?? empno}`, body: reason, relatedEntityType: "PhonePunch", relatedEntityId: id, severity: "warning", requiresAction: false, dedupeKey: `phonepunch:${id}:${r}` });
        }
    } catch (e) { console.error("[phone-punch] could not notify:", e); }
}

export interface PunchInput { descriptor?: unknown; lat: unknown; lng: unknown; accuracy: unknown; challenge: unknown; liveness: unknown; ip?: string }
export interface PunchOutcome { ok: boolean; status: number; result: "RECORDED" | "FLAGGED" | "REJECTED"; message: string; site?: string; at?: Date }

export async function punch(empno: string, inp: PunchInput): Promise<PunchOutcome> {
    const s = await settings();
    if (!s.enabled) return { ok: false, status: 403, result: "REJECTED", message: "Phone punch is not switched on for the company." };
    const p = await getProfile(empno);
    if (!p || !p.enabled) return { ok: false, status: 403, result: "REJECTED", message: "Phone punch is not enabled for you. Ask HR." };
    if (p.consent_version !== CONSENT_VERSION) return { ok: false, status: 403, result: "REJECTED", message: "Please read the notice first." };
    const method = "FACE";
    const reject = async (reason: string, status = 400): Promise<PunchOutcome> => { await log(empno, "REJECTED", { reason, method, ip: inp.ip }); return { ok: false, status, result: "REJECTED", message: reason }; };

    const lat = Number(inp.lat), lng = Number(inp.lng), acc = Number(inp.accuracy);
    if (![lat, lng, acc].every(Number.isFinite) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || acc < 0) return reject("Your location could not be read. Turn location on and try again.");
    const ch = checkChallenge(empno, inp.challenge);
    if (!ch.ok) return reject("That attempt expired. Please try again.");

    const sites = await sitesFor(p.site_ids);
    if (!sites.length) return reject("No work site is set for you. Ask HR.", 403);
    let best: { id: string; name: string; d: number; r: number } | null = null;
    for (const st of sites) {
        const d = metersBetween(lat, lng, st.latitude, st.longitude);
        if (!best || d < best.d) best = { id: st.id, name: st.name, d, r: st.radius_m };
    }
    const b = best!;
    if (!p.template_enc) return reject("Your face is not set up yet. Open the enrolment first.", 403);
    if (inp.liveness !== true) {
        const id = await log(empno, "FLAGGED", { reason: "The live check (blink or turn) was not completed", siteId: b.id, distance: b.d, accuracy: acc, method, ip: inp.ip });
        await flag(empno, id, "The live check was not completed.");
        return { ok: false, status: 202, result: "FLAGGED", message: "Sent to your department head and HR to confirm." };
    }
    if (!isDescriptor(inp.descriptor)) return reject("The camera check did not work. Try again in better light.");
    const face = euclid(decryptTemplate(p.template_enc), inp.descriptor);
    const faceOk = face <= s.threshold;
    const near = b.d <= b.r;
    const accurate = acc <= s.maxAccuracy;
    if (near && accurate && faceOk) {
        const at = new Date();
        await recordPunch(empno, at, "PHONE_FACE", `phone:${b.id}`);
        await log(empno, "RECORDED", { siteId: b.id, distance: b.d, accuracy: acc, face, method, ip: inp.ip });
        return { ok: true, status: 200, result: "RECORDED", message: `Recorded at ${at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })}`, site: b.name, at };
    }
    const reason = !near ? `Outside the work site (${Math.round(b.d)} m from ${b.name}; allowed ${b.r} m)` : !accurate ? `Location too imprecise (${Math.round(acc)} m)` : "Face did not match";
    const id = await log(empno, "FLAGGED", { reason, siteId: b.id, distance: b.d, accuracy: acc, face, method, ip: inp.ip });
    await flag(empno, id, reason);
    return { ok: false, status: 202, result: "FLAGGED", message: "This could not be confirmed, so it was sent to your department head and HR to decide. Nothing is lost." };
}

/** Deletes face templates of people who have left. Run daily. */
export async function deleteTemplatesOfLeavers(): Promise<number> {
    return prisma.$executeRaw`update hr_phone_profiles p set template_enc = null, enrolled_at = null, enabled = false, updated_at = now() where template_enc is not null and exists (select 1 from "Employee" e where e."EMPNO" = p.employee_id and (e.status = 'EXITED' or e."deletedAt" is not null))`;
}
