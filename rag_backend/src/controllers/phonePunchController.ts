import { outsideVisits } from "../services/outsideVisits.service";
import { subordinatesOf } from "../utils/areaAccess";
import { Response } from "express";
import crypto from "crypto";
import prisma from "../prisma/client";
import { HrmsRequest } from "../middleware/rbac";
import { AuditService } from "../services/audit.service";
import { PolicyConfigService } from "../services/policyConfig.service";
import { areaLevelFor, usersHolding } from "../utils/areaAccess";
import * as pp from "../services/phonePunch.service";

const me = (req: HrmsRequest) => String(req.user?.employee_id ?? req.user?.empno ?? "");
const ip = (req: HrmsRequest) => req.ip;
const str = (v: unknown, max = 120) => (typeof v === "string" ? v.trim().slice(0, max) : "");

// ── the person ──────────────────────────────────────────────────────────────

// Off: the notice is only acknowledged. On: the person may refuse or withdraw, and then punches on the office device.
const consentChoice = async () => (await PolicyConfigService.get<boolean>("attendance.phone_punch.consent_choice")) === true;

export const getMine = async (req: HrmsRequest, res: Response) => {
    const empno = me(req);
    const [s, p] = await Promise.all([pp.settings(), pp.getProfile(empno)]);
    const sites = p ? await pp.sitesFor(p.site_ids) : [];
    return res.json({
        success: true,
        companyEnabled: s.enabled,
        consentChoice: await consentChoice(),
        enabled: !!p?.enabled,
        method: "FACE",
        consented: p?.consent_version === pp.CONSENT_VERSION,
        enrolled: !!p?.enrolled_at,
        consentVersion: pp.CONSENT_VERSION,
        consentText: pp.CONSENT_TEXT,
        sites: sites.map((x) => ({ id: x.id, name: x.name, latitude: x.latitude, longitude: x.longitude, radius: x.radius_m })),
        today: await todaysTimes(me(req)),
        maxAccuracy: s.maxAccuracy,
        mapsKey: process.env.MAPS_BROWSER_KEY || null,
    });
};

export const postConsent = async (req: HrmsRequest, res: Response) => {
    const empno = me(req);
    const p = await pp.getProfile(empno);
    if (!p || !p.enabled) return res.status(403).json({ success: false, message: "Phone punch is not enabled for you. Ask HR." });
    if (req.body?.accept === false && (await consentChoice())) {
        await prisma.$executeRaw`update hr_phone_profiles set template_enc = null, enrolled_at = null, consent_at = null, consent_version = null, refused_at = now(), updated_at = now() where employee_id = ${empno}`;
        await AuditService.logAction({ userId: req.user?.id, action: "Phone punch: agreement refused or withdrawn", moduleName: "Attendance", targetEmpno: empno, entityType: "PhonePunch", ipAddress: ip(req) });
        return res.json({ success: true });
    }
    if (req.body?.accept !== true) return res.status(400).json({ success: false, message: "Please read the notice first." });
    // An acknowledgement that the notice was read, not a consent: face and location are required.
    // A new notice also means a new face set-up: the stronger method replaces anything captured before it.
    await prisma.$executeRaw`update hr_phone_profiles set
        template_enc = case when consent_version = any(${pp.SAME_METHOD_VERSIONS}) then template_enc else null end,
        enrolled_at = case when consent_version = any(${pp.SAME_METHOD_VERSIONS}) then enrolled_at else null end,
        consent_at = now(), consent_version = ${pp.CONSENT_VERSION}, refused_at = null, updated_at = now() where employee_id = ${empno}`;
    await AuditService.logAction({ userId: req.user?.id, action: "Phone punch: notice read", moduleName: "Attendance", targetEmpno: empno, entityType: "PhonePunch", ipAddress: ip(req) });
    return res.json({ success: true });
};

export const postEnrol = async (req: HrmsRequest, res: Response) => {
    const empno = me(req);
    const p = await pp.getProfile(empno);
    if (!p || !p.enabled || p.consent_version !== pp.CONSENT_VERSION) return res.status(403).json({ success: false, message: "Please read the notice first." });
    // Once set up, only HR can clear it (switch the person off and on). Otherwise someone holding another person's
    // login could replace the face with their own.
    if (p.enrolled_at) return res.status(409).json({ success: false, message: "Your face is already set up. Ask HR to reset it." });
    if (!pp.isDescriptor(req.body?.descriptor)) return res.status(400).json({ success: false, message: "The camera check did not work. Try again." });
    const enc = pp.encryptTemplate(req.body.descriptor);
    await prisma.$executeRaw`update hr_phone_profiles set template_enc = ${enc}, enrolled_at = now(), updated_at = now() where employee_id = ${empno}`;
    await AuditService.logAction({ userId: req.user?.id, action: "Phone punch: face set up", moduleName: "Attendance", targetEmpno: empno, entityType: "PhonePunch", ipAddress: ip(req) });
    return res.json({ success: true });
};

export const getChallenge = async (req: HrmsRequest, res: Response) => {
    const c = pp.newChallenge(me(req));
    return res.json({ success: true, actions: c.actions, token: c.token, expiresAt: c.exp });
};

/** Asked before the camera opens: would this punch be refused whatever the face says? */
export const postPrecheck = async (req: HrmsRequest, res: Response) => {
    const message = await pp.refusalBeforeCamera(me(req), req.body?.direction, Number(req.body?.lat), Number(req.body?.lng));
    return res.json({ success: true, message });
};

export const postPunch = async (req: HrmsRequest, res: Response) => {
    try {
        const out = await pp.punch(me(req), { descriptor: req.body?.descriptor, lat: req.body?.lat, lng: req.body?.lng, accuracy: req.body?.accuracy, challenge: req.body?.challenge, selfie: req.body?.selfie, note: req.body?.note, direction: req.body?.direction, ip: ip(req) });
        return res.status(out.status).json({ success: out.ok, result: out.result, message: out.message, site: out.site, at: out.at });
    } catch (e) {
        console.error("[phone-punch] failed:", e);
        // A fault on our side is written down for HR, so it can be told apart from a person who never tried.
        await prisma.$executeRaw`insert into hr_phone_attempts (employee_id, stage, step, message, device) values (${me(req)}, 'FAIL', 'server', ${("Server error: " + (e instanceof Error ? e.message : String(e))).slice(0, 300)}, ${String(req.headers["user-agent"] ?? "").slice(0, 160)})`.catch(() => undefined);
        return res.status(500).json({ success: false, message: "We couldn't record the punch. Please try again." });
    }
};

/** The phone reports that a try started, or where it failed (camera, location, models, network). */
export const postAttempt = async (req: HrmsRequest, res: Response) => {
    const stage = req.body?.stage === "FAIL" ? "FAIL" : req.body?.stage === "START" ? "START" : null;
    if (!stage) return res.status(400).json({ success: false });
    const when = typeof req.body?.at === "string" && Math.abs(Date.now() - Date.parse(req.body.at)) < 3 * 86_400_000 ? new Date(req.body.at) : new Date();
    await prisma.$executeRaw`insert into hr_phone_attempts (employee_id, at, stage, step, message, device) values (${me(req)}, ${when}, ${stage}, ${str(req.body?.step, 60) || null}, ${str(req.body?.message, 300) || null}, ${String(req.headers["user-agent"] ?? "").slice(0, 160)})`;
    return res.json({ success: true });
};

/** A person who punched in away from the office has moved away from that place, or their location went off. One row, no trail. */
export const postPresence = async (req: HrmsRequest, res: Response) => {
    const kind = req.body?.kind === "LOST" ? "LOST" : req.body?.kind === "LEFT" ? "LEFT" : null;
    if (!kind) return res.status(400).json({ success: false, message: "Unknown event." });
    const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(Math.min(Math.max(v, 0), 1_000_000)) : null);
    // Only after a phone punch of today: nothing is recorded for a person who has not punched.
    const today = await todaysTimes(me(req));
    if (!today?.in || today.out) return res.json({ success: true, ignored: true });
    await prisma.$executeRaw`insert into hr_phone_presence (employee_id, kind, distance_m, accuracy_m) values (${me(req)}, ${kind}, ${n(req.body?.distance)}, ${n(req.body?.accuracy)})`;
    return res.json({ success: true });
};

// ── HR ──────────────────────────────────────────────────────────────────────

export const adminOverview = async (_req: HrmsRequest, res: Response) => {
    const s = await pp.settings();
    const sites = await prisma.$queryRaw<pp.Site[]>`select id, name, latitude, longitude, radius_m, is_active from hr_phone_sites order by name`;
    const profiles = await prisma.$queryRaw<{ employee_id: string; enabled: boolean; method: string; site_ids: string[]; consent_at: Date | null; refused_at: Date | null; enrolled_at: Date | null }[]>`select employee_id, enabled, method, site_ids, consent_at, refused_at, enrolled_at from hr_phone_profiles`;
    const names = new Map((await prisma.employee.findMany({ where: { EMPNO: { in: profiles.map((p) => p.employee_id) } }, select: { EMPNO: true, name: true, department: true } })).map((e) => [e.EMPNO, e]));
    const flagged = await prisma.$queryRaw<{ id: string; employee_id: string; at: Date; reason: string | null; distance_m: number | null; face_distance: number | null; result: string }[]>`select id, employee_id, at, reason, distance_m, face_distance, result from hr_phone_punch_log where result in ('FLAGGED') order by at desc limit 100`;
    const recent = await prisma.$queryRaw<{ id: string; employee_id: string; at: Date; reason: string | null; result: string }[]>`select id, employee_id, at, reason, result from hr_phone_punch_log where result in ('RECORDED','APPROVED','DECLINED','REJECTED') order by at desc limit 50`;
    const nm = async (rows: { employee_id: string }[]) => {
        const need = rows.map((r) => r.employee_id).filter((e) => !names.has(e));
        if (need.length) for (const e of await prisma.employee.findMany({ where: { EMPNO: { in: need } }, select: { EMPNO: true, name: true, department: true } })) names.set(e.EMPNO, e);
    };
    await nm(flagged); await nm(recent);
    const nameOf = (e: string) => names.get(e)?.name ?? e;
    return res.json({
        success: true,
        settings: { enabled: s.switchedOn, checklistDone: s.checklistDone, active: s.enabled, threshold: s.threshold, maxAccuracy: s.maxAccuracy },
        sites,
        people: profiles.map((p) => ({ ...p, name: nameOf(p.employee_id), department: names.get(p.employee_id)?.department ?? null })),
        flagged: flagged.map((f) => ({ ...f, name: nameOf(f.employee_id) })),
        recent: recent.map((f) => ({ ...f, name: nameOf(f.employee_id) })),
    });
};

/** Switching the company on needs the legal checklist, and only someone who holds Company Settings may do either. */
export const adminSaveSettings = async (req: HrmsRequest, res: Response) => {
    if ((await areaLevelFor(req as never, "company_settings")) !== "edit") return res.status(403).json({ success: false, message: "Only the company administrator can change this." });
    const actor = { userId: req.user?.id, actorLabel: String(req.user?.email ?? "admin") };
    const b = req.body ?? {};
    if (typeof b.checklistDone === "boolean") await PolicyConfigService.set("attendance.phone_punch.legal_checklist_done", b.checklistDone, actor);
    if (typeof b.enabled === "boolean") {
        const done = typeof b.checklistDone === "boolean" ? b.checklistDone : (await pp.settings()).checklistDone;
        if (b.enabled && !done) return res.status(400).json({ success: false, message: "Confirm the legal checklist first." });
        await PolicyConfigService.set("attendance.phone_punch.enabled", b.enabled, actor);
    }
    if (b.checklistDone === false) await PolicyConfigService.set("attendance.phone_punch.enabled", false, actor);
    await AuditService.logAction({ userId: req.user?.id, action: "Phone punch: company settings changed", moduleName: "Attendance", newValue: { enabled: b.enabled, checklistDone: b.checklistDone }, ipAddress: ip(req) });
    return res.json({ success: true });
};

const validSite = (b: Record<string, unknown>) => {
    const name = str(b.name, 80), lat = Number(b.latitude), lng = Number(b.longitude), radius = Math.round(Number(b.radius ?? 150));
    if (!name) return "Give the site a name.";
    if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lng) || Math.abs(lng) > 180) return "The latitude and longitude are not valid.";
    if (!Number.isFinite(radius) || radius < 20 || radius > 2000) return "The allowed distance needs to be between 20 and 2000 metres.";
    return { name, lat, lng, radius };
};
export const adminAddSite = async (req: HrmsRequest, res: Response) => {
    const v = validSite(req.body ?? {});
    if (typeof v === "string") return res.status(400).json({ success: false, message: v });
    const id = crypto.randomUUID();
    await prisma.$executeRaw`insert into hr_phone_sites (id, name, latitude, longitude, radius_m) values (${id}, ${v.name}, ${v.lat}, ${v.lng}, ${v.radius})`;
    await AuditService.logAction({ userId: req.user?.id, action: `Phone punch: work site added (${v.name})`, moduleName: "Attendance", entityType: "PhoneSite", entityId: id, ipAddress: ip(req) });
    return res.status(201).json({ success: true, id });
};
export const adminUpdateSite = async (req: HrmsRequest, res: Response) => {
    const v = validSite(req.body ?? {});
    if (typeof v === "string") return res.status(400).json({ success: false, message: v });
    const active = req.body?.isActive !== false;
    const n = await prisma.$executeRaw`update hr_phone_sites set name = ${v.name}, latitude = ${v.lat}, longitude = ${v.lng}, radius_m = ${v.radius}, is_active = ${active} where id = ${String(req.params.id)}`;
    if (!n) return res.status(404).json({ success: false, message: "We couldn't find that site. It may have been moved or removed." });
    await AuditService.logAction({ userId: req.user?.id, action: `Phone punch: work site changed (${v.name})`, moduleName: "Attendance", entityType: "PhoneSite", entityId: String(req.params.id), ipAddress: ip(req) });
    return res.json({ success: true });
};
export const adminDeleteSite = async (req: HrmsRequest, res: Response) => {
    const id = String(req.params.id);
    await prisma.$executeRaw`update hr_phone_profiles set site_ids = array_remove(site_ids, ${id}) where ${id} = any(site_ids)`;
    const n = await prisma.$executeRaw`delete from hr_phone_sites where id = ${id}`;
    if (!n) return res.status(404).json({ success: false, message: "We couldn't find that site. It may have been moved or removed." });
    await AuditService.logAction({ userId: req.user?.id, action: "Phone punch: work site removed", moduleName: "Attendance", entityType: "PhoneSite", entityId: id, ipAddress: ip(req) });
    return res.json({ success: true });
};

export const adminSaveProfile = async (req: HrmsRequest, res: Response) => {
    const empno = String(req.params.empNo);
    const emp = await prisma.employee.findUnique({ where: { EMPNO: empno }, select: { EMPNO: true, status: true, contractorId: true } });
    if (!emp || emp.status === "EXITED") return res.status(404).json({ success: false, message: "That employee was not found." });
    const enabled = req.body?.enabled === true;
    const method = "FACE";
    const wanted: string[] = Array.isArray(req.body?.siteIds) ? req.body.siteIds.map((x: unknown) => String(x)) : [];
    const real = wanted.length ? (await prisma.$queryRaw<{ id: string }[]>`select id from hr_phone_sites where id = any(${wanted})`).map((r) => r.id) : [];

    const prev = await pp.getProfile(empno);
    const dropFace = !enabled || (!!prev && prev.method !== method);
    await prisma.$executeRaw`insert into hr_phone_profiles (employee_id, enabled, method, site_ids, updated_at) values (${empno}, ${enabled}, ${method}, ${real}, now())
        on conflict (employee_id) do update set enabled = ${enabled}, method = ${method}, site_ids = ${real}, updated_at = now(),
            template_enc = case when ${dropFace} then null else hr_phone_profiles.template_enc end,
            enrolled_at = case when ${dropFace} then null else hr_phone_profiles.enrolled_at end`;
    await AuditService.logAction({ userId: req.user?.id, action: `Phone punch: ${enabled ? "enabled" : "disabled"} (${method})`, moduleName: "Attendance", targetEmpno: empno, entityType: "PhonePunch", ipAddress: ip(req) });
    return res.json({ success: true });
};

/** HR and finance only: every phone punch of the last days with where it was. Pictures are fetched one at a time. */
// A department head's access to their own team is not enough: it must be someone who works that module for everyone.
const mayDecide = async (req: HrmsRequest) => (await usersHolding("attendance", "edit")).some((u) => u.employee_id === me(req));
const mayReview = async (req: HrmsRequest) => (await mayDecide(req)) || (await usersHolding("payroll", "view")).some((u) => u.employee_id === me(req));

export const listProof = async (req: HrmsRequest, res: Response) => {
    // HR, finance and senior management see everyone. A department head sees their own people: place and time, no pictures.
    const all = await mayReview(req);
    let mine: string[] = [];
    if (!all) {
        if (req.user?.role !== "TEAM_LEADER") return res.status(403).json({ success: false, message: "You cannot see punch locations." });
        mine = [...(await subordinatesOf(me(req)))].filter((e) => e !== me(req));
    }
    const days = Math.min(Math.max(Number(req.query.days) || 14, 1), 90);
    const rows = await prisma.$queryRaw<{ id: string; employee_id: string; at: Date; result: string; reason: string | null; face_distance: number | null; proof_enc: string; has_picture: boolean }[]>`
        select id, employee_id, at, result, reason, face_distance, proof_enc, (selfie_enc is not null) as has_picture from hr_phone_punch_log where proof_enc is not null and at > now() - make_interval(days => ${days}::int) and (${all}::boolean or employee_id = any(${mine})) order by at desc limit 300`;
    const triedBy = await prisma.$queryRaw<{ employee_id: string }[]>`select distinct employee_id from hr_phone_attempts where at > now() - make_interval(days => ${days}::int) and (${all}::boolean or employee_id = any(${mine}))`;
    const names = new Map((await prisma.employee.findMany({ where: { EMPNO: { in: [...rows.map((r) => r.employee_id), ...triedBy.map((t) => t.employee_id)] } }, select: { EMPNO: true, name: true } })).map((e) => [e.EMPNO, e.name]));
    const canDecide = await mayDecide(req);
    // Tries that failed, and tries that started but no punch followed: what HR needs when someone says "it did not work".
    const tries = await prisma.$queryRaw<{ id: string; employee_id: string; at: Date; stage: string; step: string | null; message: string | null; device: string | null }[]>`
        select id, employee_id, at, stage, step, message, device from hr_phone_attempts where at > now() - make_interval(days => ${days}::int) and (${all}::boolean or employee_id = any(${mine})) order by at desc limit 300`;
    const punchTimes = await prisma.$queryRaw<{ employee_id: string; at: Date }[]>`select employee_id, at from hr_phone_punch_log where at > now() - make_interval(days => ${days}::int) and (${all}::boolean or employee_id = any(${mine}))`;
    const attempts = tries.filter((t) => t.stage === "FAIL" || (Date.now() - t.at.getTime() > 15 * 60_000 && !punchTimes.some((p) => p.employee_id === t.employee_id && p.at >= t.at && p.at.getTime() - t.at.getTime() < 15 * 60_000)))
        .map((t) => ({ id: t.id, empNo: t.employee_id, at: t.at, kind: t.stage === "FAIL" ? "FAIL" : "NO_PUNCH", step: t.step, message: t.message, device: t.device }));
    const punches = rows.map(({ proof_enc, ...r }) => {
        let proof: pp.Proof | null = null;
        try { proof = JSON.parse(pp.openText(proof_enc)); } catch { /* written with another key */ }
        return { ...r, name: names.get(r.employee_id) ?? r.employee_id, proof, has_picture: all && r.has_picture, face_distance: all ? r.face_distance : null };
    });
    const visits = await outsideVisits(punches.map((p) => ({ id: p.id, employee_id: p.employee_id, at: p.at, result: p.result, direction: p.proof?.direction, office: !!p.proof?.place, place: p.proof?.place ?? p.proof?.address ?? null, note: p.proof?.note ?? "" })));
    return res.json({
        success: true,
        canDecide: all && canDecide,
        pictures: all,
        mapsKey: process.env.MAPS_BROWSER_KEY || null,
        punches,
        attempts: attempts.map((a) => ({ ...a, name: names.get(a.empNo) ?? a.empNo })),
        visits: visits.map((v) => ({ ...v, name: names.get(v.empNo) ?? v.empNo })),
    });
};

export const getPicture = async (req: HrmsRequest, res: Response) => {
    if (!(await mayReview(req))) return res.status(403).json({ success: false, message: "See punch pictures is done by HR and finance. Please ask them if you need a hand." });
    const rows = await prisma.$queryRaw<{ employee_id: string; selfie_enc: string | null }[]>`select employee_id, selfie_enc from hr_phone_punch_log where id = ${String(req.params.id)}`;
    if (!rows[0]?.selfie_enc) return res.status(404).json({ success: false, message: "There is no picture for this punch." });
    await AuditService.logAction({ userId: req.user?.id, action: "Phone punch: picture viewed", moduleName: "Attendance", targetEmpno: rows[0].employee_id, entityType: "PhonePunch", entityId: String(req.params.id), ipAddress: ip(req) });
    return res.json({ success: true, picture: pp.openText(rows[0].selfie_enc) });
};

export const lookUpPlace = async (req: HrmsRequest, res: Response) => {
    // The same people who see the punch: HR, finance and senior management, or the head of that person.
    const all = await mayReview(req);
    if (!all && req.user?.role !== "TEAM_LEADER") return res.status(403).json({ success: false, message: "You cannot see punch locations." });
    const found = await pp.placeOfPunch(String(req.params.id)).catch((e) => { console.error("[phone-punch] place lookup:", e); return null; });
    if (!found) return res.status(404).json({ success: false, message: "We couldn't find that punch. It may have been moved or removed." });
    if (!all && !(await subordinatesOf(me(req))).has(found.employeeId)) return res.status(403).json({ success: false, message: "This person is not in your team." });
    return res.json({ success: true, ...found.place });
};

/** HR decides a punch the system held back, or takes back one that turns out not to be genuine. */
export const decideFlagged = async (req: HrmsRequest, res: Response) => {
    const id = String(req.params.id);
    const decision = req.body?.decision === "APPROVED" ? "APPROVED" : req.body?.decision === "REJECTED" ? "DECLINED" : null;
    if (!decision) return res.status(400).json({ success: false, message: "Choose approve or decline." });
    const rows = await prisma.$queryRaw<{ id: string; employee_id: string; at: Date; result: string }[]>`select id, employee_id, at, result from hr_phone_punch_log where id = ${id}`;
    const row = rows[0];
    const takingBack = !!row && row.result !== "FLAGGED" && ["RECORDED", "APPROVED"].includes(row.result) && decision === "DECLINED";
    if (!row || (row.result !== "FLAGGED" && !takingBack)) return res.status(404).json({ success: false, message: "That request was not found or is already decided." });
    const caller = me(req);
    const hr = (await usersHolding("attendance", "edit")).some((u) => u.employee_id === caller);
    if (!hr) return res.status(403).json({ success: false, message: "Only HR can decide this." });
    if (caller === row.employee_id) return res.status(403).json({ success: false, message: "You can't yet decide your own punch." });
    if (decision === "APPROVED") {
        const held = await prisma.$queryRaw<{ proof_enc: string | null }[]>`select proof_enc from hr_phone_punch_log where id = ${String(req.params.id)}`;
        let direction: pp.Direction | undefined;
        try { direction = held[0]?.proof_enc ? (JSON.parse(pp.openText(held[0].proof_enc)) as pp.Proof).direction : undefined; } catch { /* older proof */ }
        await pp.recordPunch(row.employee_id, row.at, "PHONE_APPROVED", `approved:${caller}`, direction);
    }
    if (takingBack) await pp.removePunch(row.employee_id, row.at);
    await prisma.$executeRaw`update hr_phone_punch_log set result = ${decision === "APPROVED" ? "APPROVED" : "DECLINED"}, decided_by = ${caller}, decided_at = now() where id = ${id}`;
    await AuditService.logAction({ userId: req.user?.id, action: `Phone punch ${decision === "APPROVED" ? "approved" : "declined"}`, moduleName: "Attendance", targetEmpno: row.employee_id, entityType: "PhonePunch", entityId: id, ipAddress: ip(req) });
    return res.json({ success: true });
};

/** What is already on today's attendance, so the punch screen can say it and offer the other direction. */
async function todaysTimes(empno: string) {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    const r = await prisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId: empno, date } }, select: { punchIn: true, punchOut: true } });
    return { in: r?.punchIn ?? null, out: r?.punchOut ?? null };
}
