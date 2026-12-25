import { isManagerApplicant } from "./seniorOnly.service";
import crypto from "crypto";
import prisma from "../prisma/client";
import { PolicyConfigService } from "./policyConfig.service";
import { NotificationService } from "./notification.service";
import { foldEmployeeDay } from "./biometricAttendance.service";
import { usersHolding } from "../utils/areaAccess";
import { placeAt, Place } from "./placeName.service";

/**
 * Punching in and out from a phone.
 *  - off for the company until an administrator confirms the legal checklist, and off per person until HR enables them;
 *  - face and location are both required, with no consent choice and no location-only option (owner's decision,
 *    compliance register R3, to be confirmed by the owner's lawyer). Each person reads a notice before first use;
 *  - a punch is accepted from anywhere (people go straight to clients and banks). Where it was and a small picture
 *    taken at that moment are kept, encrypted, for HR and finance (owner's decision, 2026-11-29);
 *  - the time is the server's time and the face must match; anything doubtful is not counted until HR decides.
 * Location and face matching can be fooled. The picture, the place and the warning signs let HR catch it.
 */

export const CONSENT_VERSION = "2026-12-v6-leave-detection";
/** Earlier notices under which a face was set up by the same method: reading the new notice keeps that set-up. */
export const SAME_METHOD_VERSIONS = [CONSENT_VERSION, "2026-12-v5-google-maps", "2026-12-v4-department-head", "2026-11-v3-picture-and-place"];
export const SELFIE_DAYS = 90;
export const CONSENT_TEXT = [
    "Please add punching in and out from your phone uses face recognition and your location. Both.",
    "Each time you punch, these are saved: where you were (map position), what you wrote about the visit, and a small picture of you taken at that moment.",
    `Who can see it, to check attendance only: HR, finance and senior management see all of it. Your department head sees where and when you punched, what you wrote and how long you were there, not your picture. The picture is deleted after ${SELFIE_DAYS} days.`,
    "The map, the address and the names of nearby places come from Google Maps. Google is sent the map position, not who you are, under Google's privacy policy. The address is not saved here.",
    "Your face is also kept as a set of numbers so it can be matched. That is removed when you leave or when phone punch is switched off for you.",
    "Location is read when you punch. If you punch In away from the office, your location is also read while this page stays open, until you are about 50 m from that place or punch Out, so the time you spent there can be counted. Only the moment you moved away and the distance are saved, not a trail of where you went. It is never read in the background when this page is closed. Questions or a complaint: speak to HR.",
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

/** Encrypts any small piece of proof (where, or the picture) with the phone-punch key. */
export function sealText(text: string): string {
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv("aes-256-gcm", key(), iv);
    const enc = Buffer.concat([c.update(text, "utf8"), c.final()]);
    return Buffer.concat([iv, c.getAuthTag(), enc]).toString("base64");
}
export function openText(b64: string): string {
    const raw = Buffer.from(b64, "base64");
    const d = crypto.createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8");
}

export type Direction = "IN" | "OUT";
export interface Proof { direction?: Direction; lat: number; lng: number; accuracy: number; note: string; warnings: string[]; place: string | null; address: string | null; nearby: { name: string; kind: string; meters: number }[] }

/** A small JPEG, as base64 without any prefix. */
const isSelfie = (v: unknown): v is string => typeof v === "string" && v.length > 1000 && v.length < 160_000 && v.startsWith("/9j/") && /^[A-Za-z0-9+/=]+$/.test(v);

/**
 * A camera never gives the same reading twice. The same picture, or a face reading the same to the last digit as an
 * earlier punch, means saved data was sent again. This is checked here, not on the phone.
 */
export function replaySigns(face: number, selfie: string, earlier: { face: number | null; selfie: string | null }[]): string[] {
    const out: string[] = [];
    if (face < 0.02) out.push("The face reading is a copy of the saved set-up, not a fresh look from the camera");
    else if (earlier.some((e) => e.face !== null && Math.abs(e.face - face) < 1e-6)) out.push("The face reading is exactly the same as an earlier punch");
    if (earlier.some((e) => e.selfie === selfie)) out.push("The same picture as an earlier punch was sent again");
    return out;
}

async function earlierProofs(empno: string) {
    const rows = await prisma.$queryRaw<{ face_distance: number | null; selfie_enc: string | null }[]>`select face_distance, selfie_enc from hr_phone_punch_log where employee_id = ${empno} and result in ('RECORDED','APPROVED','FLAGGED') order by at desc limit 20`;
    return rows.map((r) => {
        let selfie: string | null = null;
        try { selfie = r.selfie_enc ? openText(r.selfie_enc) : null; } catch { /* unreadable rows prove nothing */ }
        return { face: r.face_distance === null ? null : Number(r.face_distance), selfie };
    });
}

/** Signs of a faked location or an impossible journey. Any one of them holds the punch for HR. */
async function warningsFor(empno: string, at: Date, lat: number, lng: number, acc: number): Promise<string[]> {
    const rows = await prisma.$queryRaw<{ at: Date; proof_enc: string }[]>`select at, proof_enc from hr_phone_punch_log where employee_id = ${empno} and proof_enc is not null and result in ('RECORDED','APPROVED','FLAGGED') order by at desc limit 20`;
    const out: string[] = [];
    if (acc < 3) out.push("The phone reported an unrealistically exact position (a sign of a fake-location app)");
    for (let i = 0; i < rows.length; i++) {
        let p: Proof;
        try { p = JSON.parse(openText(rows[i].proof_enc)); } catch { continue; }
        const metres = metersBetween(lat, lng, p.lat, p.lng);
        if (i === 0) {
            const hours = Math.max((at.getTime() - new Date(rows[i].at).getTime()) / 3_600_000, 1 / 60);
            if (metres > 2000 && metres / 1000 / hours > 150) out.push(`Impossible journey: ${Math.round(metres / 1000)} km since the punch ${Math.max(1, Math.round(hours * 60))} minutes earlier`);
        }
        if (p.lat === lat && p.lng === lng && p.accuracy === acc) { out.push("Exactly the same position as an earlier punch, to the last digit (real GPS always drifts a little)"); break; }
    }
    return out;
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
    // The two head turns in a random order, so a prepared video is unlikely to match.
    // Blinking was dropped (unreliable on many phones); the two head turns remain.
    const actions = crypto.randomInt(2) ? ["turn_left", "turn_right"] : ["turn_right", "turn_left"];
    const action = actions.join("+");
    const exp = Date.now() + MAX_AGE_MS;
    const nonce = crypto.randomBytes(12).toString("hex");
    const body = `${empno}|${action}|${exp}|${nonce}`;
    return { action, actions, exp, nonce, token: `${body}|${sign(body)}` };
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
    return { enabled: !!enabled && !!checklist, switchedOn: !!enabled, checklistDone: !!checklist, threshold: Number(threshold) || 0.45, maxAccuracy: Number(maxAcc) || 100 };
}

export type Profile = { outOnly?: boolean; employee_id: string; enabled: boolean; method: string; site_ids: string[]; consent_version: string | null; consent_at: Date | null; refused_at: Date | null; template_enc: string | null; enrolled_at: Date | null };
export async function getProfile(empno: string): Promise<Profile | null> {
    // Phone punch is only for the people an administrator switches on, one by one (owner's decision, 2026-11-28).
    // Nobody is switched on by default; everyone else keeps punching on the office device.
    // Department heads and managers may also punch OUT from their phone (leaving from outside), when that switch is on.
    let row = (await prisma.$queryRaw<Profile[]>`select * from hr_phone_profiles where employee_id = ${empno}`)[0];
    if (row?.enabled || (await PolicyConfigService.get<boolean>("attendance.phone_punch.managers_out.enabled")) === false || !(await isManagerApplicant(empno))) return row ?? null;
    if (!row) {
        await prisma.$executeRaw`insert into hr_phone_profiles (employee_id, enabled, method, site_ids, updated_at) values (${empno}, false, 'FACE', '{}', now()) on conflict (employee_id) do nothing`;
        row = (await prisma.$queryRaw<Profile[]>`select * from hr_phone_profiles where employee_id = ${empno}`)[0];
    }
    return { ...row, enabled: true, outOnly: true };
}

/** Whether this person is shown phone punch at all: the company switch is on and they have been switched on. */
export async function allowedFor(empno: string): Promise<boolean> {
    if (!empno) return false;
    const [s, p] = await Promise.all([settings(), getProfile(empno)]);
    return s.enabled && !!p?.enabled;
}
export type Site = { id: string; name: string; latitude: number; longitude: number; radius_m: number; is_active: boolean };
export async function sitesFor(ids: string[]): Promise<Site[]> {
    // No particular places chosen for the person means any of the company's work sites.
    if (!ids.length) return prisma.$queryRaw<Site[]>`select id, name, latitude, longitude, radius_m, is_active from hr_phone_sites where is_active = true`;
    return prisma.$queryRaw<Site[]>`select id, name, latitude, longitude, radius_m, is_active from hr_phone_sites where id = any(${ids}) and is_active = true`;

}

async function log(empno: string, result: string, f: { reason?: string; siteId?: string | null; distance?: number | null; accuracy?: number | null; face?: number | null; method?: string; ip?: string; at?: Date; proof?: Proof; selfie?: string }) {
    const id = crypto.randomUUID();
    const proof = f.proof ? sealText(JSON.stringify(f.proof)) : null;
    const selfie = f.selfie ? sealText(f.selfie) : null;
    await prisma.$executeRaw`insert into hr_phone_punch_log (id, employee_id, at, result, reason, site_id, distance_m, accuracy_m, face_distance, method, ip, proof_enc, selfie_enc) values (${id}, ${empno}, ${f.at ?? new Date()}, ${result}, ${f.reason ?? null}, ${f.siteId ?? null}, ${f.distance ?? null}, ${f.accuracy ?? null}, ${f.face ?? null}, ${f.method ?? null}, ${f.ip ?? null}, ${proof}, ${selfie})`;
    return id;
}

/** What Google Maps says is at a punch, asked for at the moment someone looks. Not saved (Google's terms). */
export async function placeOfPunch(id: string): Promise<{ employeeId: string; place: Place } | null> {
    const rows = await prisma.$queryRaw<{ employee_id: string; proof_enc: string | null }[]>`select employee_id, proof_enc from hr_phone_punch_log where id = ${id}`;
    if (!rows[0]?.proof_enc) return null;
    const proof: Proof = JSON.parse(openText(rows[0].proof_enc));
    return { employeeId: rows[0].employee_id, place: await placeAt(proof.lat, proof.lng) };
}

/** Takes a counted phone punch out of attendance again (HR found it was not genuine). */
export async function removePunch(empno: string, at: Date) {
    await prisma.biometricPunch.deleteMany({ where: { deviceSerial: "PHONE", deviceUserId: empno, punchAt: at } });
    const day = new Date(at); day.setHours(0, 0, 0, 0);
    const prev = new Date(day); prev.setDate(prev.getDate() - 1);
    for (const d of [day, prev]) { try { await foldEmployeeDay(empno, d); } catch (e) { console.error("[phone-punch] fold failed:", e); } }
}

/** Writes the punch into the same place the office device writes, so pay, lateness and the register treat it the same. */
export async function recordPunch(empno: string, at: Date, how: string, note: string, direction?: Direction) {
    // 0 = in, 1 = out, the same codes the office terminal uses.
    await prisma.biometricPunch.create({ data: { deviceSerial: "PHONE", deviceUserId: empno, punchAt: at, deviceStatus: direction ? (direction === "IN" ? "0" : "1") : null, verifyMode: how, employeeId: empno, rawLine: note } });
    const day = new Date(at); day.setHours(0, 0, 0, 0);
    const prev = new Date(day); prev.setDate(prev.getDate() - 1);
    for (const d of [day, prev]) { try { await foldEmployeeDay(empno, d); } catch (e) { console.error("[phone-punch] fold failed:", e); } }
}

async function flag(empno: string, id: string, reason: string) {
    try {
        const emp = await prisma.employee.findUnique({ where: { EMPNO: empno }, select: { name: true, reportingManagerId: true, department: true } });
        // Only HR is told: the picture and the place are for HR (and finance) alone.
        const to = new Set<string>();
        for (const u of await usersHolding("attendance", "edit")) to.add(u.employee_id);
        to.delete(empno);
        for (const r of to) {
            await NotificationService.send({ recipientEmployeeId: r, type: "phone_punch_review", title: `Phone punch to review: ${emp?.name ?? empno}`, body: reason, relatedEntityType: "PhonePunch", relatedEntityId: id, severity: "warning", requiresAction: false, dedupeKey: `phonepunch:${id}:${r}` });
        }
    } catch (e) { console.error("[phone-punch] could not notify:", e); }
}

export interface PunchInput { descriptor?: unknown; lat: unknown; lng: unknown; accuracy: unknown; challenge: unknown; selfie?: unknown; note?: unknown; direction?: unknown; ip?: string }
export interface PunchOutcome { ok: boolean; status: number; result: "RECORDED" | "FLAGGED" | "REJECTED"; message: string; site?: string; at?: Date; id?: string }

const OTHER_PERSON_MARGIN = 0.1;

export async function refusalBeforeCamera(empno: string, direction: unknown, lat: number, lng: number): Promise<string | null> {
    const p = await getProfile(empno);
    if (p?.outOnly && direction === "IN") return "Phone punch is for punching out only. Punch in on the office device.";
    if (direction !== "OUT" || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    if ((await PolicyConfigService.get<boolean>("attendance.phone_punch.premises_device_only.enabled")) === false) return null;
    const inside = (await sitesFor([])).find((st) => metersBetween(lat, lng, st.latitude, st.longitude) <= st.radius_m);
    return inside ? `You are at ${inside.name}. Please punch out on the office device.` : null;
}

export async function punch(empno: string, inp: PunchInput): Promise<PunchOutcome> {
    const s = await settings();
    if (!s.enabled) return { ok: false, status: 403, result: "REJECTED", message: "Phone punch is not switched on for the company." };
    const p = await getProfile(empno);
    if (!p || !p.enabled) return { ok: false, status: 403, result: "REJECTED", message: "Phone punch is not enabled for you. Ask HR." };
    if (p.consent_version !== CONSENT_VERSION) return { ok: false, status: 403, result: "REJECTED", message: "Please read the notice first." };
    const method = "FACE";
    const reject = async (reason: string, status = 400): Promise<PunchOutcome> => { await log(empno, "REJECTED", { reason, method, ip: inp.ip }); return { ok: false, status, result: "REJECTED", message: reason }; };

    const direction = inp.direction === "IN" || inp.direction === "OUT" ? inp.direction : null;
    if (p.outOnly && direction === "IN") return reject("Phone punch is for punching out only. Punch in on the office device.");
    if (!direction) return reject("Choose In or Out. If you can't yet see the choice, close the app and open it again.");
    const lat = Number(inp.lat), lng = Number(inp.lng), acc = Number(inp.accuracy);
    if (![lat, lng, acc].every(Number.isFinite) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || acc < 0) return reject("Your location could not be read. Turn location on and try again.");
    const ch = checkChallenge(empno, inp.challenge);
    if (!ch.ok) return reject("That attempt ended. Please try again.");

    if (!p.template_enc) return reject("Your face is not set up yet. Set it up first.", 403);
    if (!isSelfie(inp.selfie)) return reject("The camera did not give a picture. Please try again.");
    // The work sites no longer decide anything; they only name the place when the punch is inside one.
    const sites = await sitesFor([]);
    let best: { id: string; name: string; d: number; r: number } | null = null;
    for (const st of sites) {
        const d = metersBetween(lat, lng, st.latitude, st.longitude);
        if (!best || d < best.d) best = { id: st.id, name: st.name, d, r: st.radius_m };
    }
    const inside = best && best.d <= best.r ? best : null;
    // At the company premises the punch-out is made on the office device, so the two can never disagree.
    if (direction === "OUT" && inside && (await PolicyConfigService.get<boolean>("attendance.phone_punch.premises_device_only.enabled")) !== false) {
        return reject(`You are at ${inside.name}. Please punch out on the office device.`);
    }
    const note = typeof inp.note === "string" ? inp.note.trim().slice(0, 200) : "";
    if (!inside && note.length < 3) return reject("You are away from the office. Write where you are and why.");

    // No reading of the face (dark, turned away): the punch is still taken, with its picture, for HR to confirm.
    const face = isDescriptor(inp.descriptor) ? euclid(decryptTemplate(p.template_enc), inp.descriptor) : undefined;
    const at = new Date();
    const warnings = await warningsFor(empno, at, lat, lng, acc);
    if (face === undefined) warnings.push("The face could not be read: please check the picture");
    else if (face > s.threshold) warnings.push("The face did not match");
    warnings.push(...replaySigns(face ?? Number.NaN, inp.selfie, await earlierProofs(empno)));
    if (acc > s.maxAccuracy) warnings.push(`The location was imprecise (within ${Math.round(acc)} m)`);

    // A face far from the saved one is another person: refused, not passed to HR where it could be approved by habit.
    // The picture is still kept, so HR can see who tried. A near miss goes to HR as before.
    if (face !== undefined && face > s.threshold + OTHER_PERSON_MARGIN) {
        const refused: Proof = { direction, lat, lng, accuracy: acc, note, warnings, place: inside?.name ?? null, address: null, nearby: [] };
        await log(empno, "REJECTED", { at, siteId: inside?.id ?? null, distance: best?.d ?? null, accuracy: acc, face, method, ip: inp.ip, proof: refused, selfie: inp.selfie, reason: "The face did not match" } as Parameters<typeof log>[2]);
        return { ok: false, status: 400, result: "REJECTED", message: "This face does not match the one set up for this account. The punch was not taken." };
    }
    const proof: Proof = { direction, lat, lng, accuracy: acc, note, warnings, place: inside?.name ?? null, address: null, nearby: [] };
    const common = { at, siteId: inside?.id ?? null, distance: best?.d ?? null, accuracy: acc, face, method, ip: inp.ip, proof, selfie: inp.selfie };
    if (!warnings.length) {
        await recordPunch(empno, at, "PHONE_FACE", inside ? `phone:${inside.id}` : "phone:away", direction);
        const id = await log(empno, "RECORDED", common);
        return { ok: true, status: 200, result: "RECORDED", id, message: `Punched ${direction === "IN" ? "In" : "Out"} at ${at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })}`, site: inside?.name, at };
    }
    const id = await log(empno, "FLAGGED", { ...common, reason: warnings.join("; ") });
    await flag(empno, id, warnings.join("; "));
    return { ok: false, status: 202, result: "FLAGGED", id, message: "This could not be confirmed, so it was sent to HR to decide. Nothing is lost." };
}

/** Everyone who may punch from the phone but has not set up their face is reminded, once a day, until they do. */
export async function remindFaceSetup(): Promise<number> {
    if (!(await settings()).enabled) return 0;
    const rows = await prisma.$queryRaw<{ employee_id: string }[]>`select p.employee_id from hr_phone_profiles p join "Employee" e on e."EMPNO" = p.employee_id where p.enabled = true and p.template_enc is null and e.status = 'ACTIVE' and e."deletedAt" is null`;
    const day = new Date().toISOString().slice(0, 10);
    let n = 0;
    for (const r of rows) {
        const sent = await NotificationService.send({
            recipientEmployeeId: r.employee_id, type: "phone_punch_face_setup",
            title: "Set up your face for phone punch", body: "It takes about 20 seconds: turn your head left, then right. Open Phone Punch under My HR and tap Start.",
            relatedEntityType: "PhonePunch", dedupeKey: `face-setup:${r.employee_id}:${day}`, requiresAction: true,
        }).catch(() => null);
        if (sent) n++;
    }
    return n;
}

/** The pictures are kept only for the retention period. */
export async function deleteOldSelfies(): Promise<number> {
    return prisma.$executeRaw`update hr_phone_punch_log set selfie_enc = null where selfie_enc is not null and at < now() - make_interval(days => ${SELFIE_DAYS}::int)`;
}

/** Deletes face templates of people who have left. Run daily. */
export async function deleteTemplatesOfLeavers(): Promise<number> {
    return prisma.$executeRaw`update hr_phone_profiles p set template_enc = null, enrolled_at = null, enabled = false, updated_at = now() where template_enc is not null and exists (select 1 from "Employee" e where e."EMPNO" = p.employee_id and (e.status = 'EXITED' or e."deletedAt" is not null))`;
}
