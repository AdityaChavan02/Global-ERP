import { Response } from "express";
import crypto from "crypto";
import prisma from "../prisma/client";
import { HrmsRequest } from "../middleware/rbac";
import { AuditService } from "../services/audit.service";
import { PolicyConfigService } from "../services/policyConfig.service";
import { areaLevelFor, usersHolding, subordinatesOf } from "../utils/areaAccess";
import * as pp from "../services/phonePunch.service";

const me = (req: HrmsRequest) => String(req.user?.employee_id ?? req.user?.empno ?? "");
const ip = (req: HrmsRequest) => req.ip;
const str = (v: unknown, max = 120) => (typeof v === "string" ? v.trim().slice(0, max) : "");

// ── the person ──────────────────────────────────────────────────────────────

export const getMine = async (req: HrmsRequest, res: Response) => {
    const empno = me(req);
    const [s, p] = await Promise.all([pp.settings(), pp.getProfile(empno)]);
    const sites = p ? await pp.sitesFor(p.site_ids) : [];
    return res.json({
        success: true,
        companyEnabled: s.enabled,
        enabled: !!p?.enabled,
        method: p?.method ?? "FACE",
        consented: !!p?.consent_at,
        refused: !!p?.refused_at && !p?.consent_at,
        enrolled: !!p?.enrolled_at,
        consentVersion: pp.CONSENT_VERSION,
        consentText: pp.CONSENT_TEXT,
        sites: sites.map((x) => ({ id: x.id, name: x.name, latitude: x.latitude, longitude: x.longitude, radius: x.radius_m })),
        maxAccuracy: s.maxAccuracy,
    });
};

export const postConsent = async (req: HrmsRequest, res: Response) => {
    const empno = me(req);
    const p = await pp.getProfile(empno);
    if (!p || !p.enabled) return res.status(403).json({ success: false, message: "Phone punch is not enabled for you. Ask HR." });
    const accept = req.body?.accept === true;
    if (accept) {
        await prisma.$executeRaw`update hr_phone_profiles set consent_at = now(), consent_version = ${pp.CONSENT_VERSION}, refused_at = null, updated_at = now() where employee_id = ${empno}`;
    } else {
        // Refusing is recorded, carries no penalty, and removes anything stored.
        await prisma.$executeRaw`update hr_phone_profiles set consent_at = null, consent_version = null, refused_at = now(), template_enc = null, enrolled_at = null, updated_at = now() where employee_id = ${empno}`;
    }
    await AuditService.logAction({ userId: req.user?.id, action: accept ? "Phone punch: consent given" : "Phone punch: consent refused", moduleName: "Attendance", targetEmpno: empno, entityType: "PhonePunch", ipAddress: ip(req) });
    return res.json({ success: true });
};

export const postEnrol = async (req: HrmsRequest, res: Response) => {
    const empno = me(req);
    const p = await pp.getProfile(empno);
    if (!p || !p.enabled || !p.consent_at) return res.status(403).json({ success: false, message: "Accept the notice first." });
    if (p.method !== "FACE") return res.status(400).json({ success: false, message: "You use the location-only option, so no face is needed." });
    if (!pp.isDescriptor(req.body?.descriptor)) return res.status(400).json({ success: false, message: "The camera check did not work. Try again." });
    const enc = pp.encryptTemplate(req.body.descriptor);
    await prisma.$executeRaw`update hr_phone_profiles set template_enc = ${enc}, enrolled_at = now(), updated_at = now() where employee_id = ${empno}`;
    await AuditService.logAction({ userId: req.user?.id, action: "Phone punch: face set up", moduleName: "Attendance", targetEmpno: empno, entityType: "PhonePunch", ipAddress: ip(req) });
    return res.json({ success: true });
};

export const deleteMine = async (req: HrmsRequest, res: Response) => {
    const empno = me(req);
    await prisma.$executeRaw`update hr_phone_profiles set template_enc = null, enrolled_at = null, consent_at = null, consent_version = null, updated_at = now() where employee_id = ${empno}`;
    await AuditService.logAction({ userId: req.user?.id, action: "Phone punch: consent withdrawn, face deleted", moduleName: "Attendance", targetEmpno: empno, entityType: "PhonePunch", ipAddress: ip(req) });
    return res.json({ success: true });
};

export const getChallenge = async (req: HrmsRequest, res: Response) => {
    const c = pp.newChallenge(me(req));
    return res.json({ success: true, action: c.action, token: c.token, expiresAt: c.exp });
};

export const postPunch = async (req: HrmsRequest, res: Response) => {
    try {
        const out = await pp.punch(me(req), { descriptor: req.body?.descriptor, lat: req.body?.lat, lng: req.body?.lng, accuracy: req.body?.accuracy, challenge: req.body?.challenge, liveness: req.body?.liveness, ip: ip(req) });
        return res.status(out.status).json({ success: out.ok, result: out.result, message: out.message, site: out.site, at: out.at });
    } catch (e) {
        console.error("[phone-punch] failed:", e);
        return res.status(500).json({ success: false, message: "Could not record the punch. Try again." });
    }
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
    if (!Number.isFinite(radius) || radius < 20 || radius > 2000) return "The allowed distance must be between 20 and 2000 metres.";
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
    if (!n) return res.status(404).json({ success: false, message: "That site was not found." });
    await AuditService.logAction({ userId: req.user?.id, action: `Phone punch: work site changed (${v.name})`, moduleName: "Attendance", entityType: "PhoneSite", entityId: String(req.params.id), ipAddress: ip(req) });
    return res.json({ success: true });
};
export const adminDeleteSite = async (req: HrmsRequest, res: Response) => {
    const id = String(req.params.id);
    await prisma.$executeRaw`update hr_phone_profiles set site_ids = array_remove(site_ids, ${id}) where ${id} = any(site_ids)`;
    const n = await prisma.$executeRaw`delete from hr_phone_sites where id = ${id}`;
    if (!n) return res.status(404).json({ success: false, message: "That site was not found." });
    await AuditService.logAction({ userId: req.user?.id, action: "Phone punch: work site removed", moduleName: "Attendance", entityType: "PhoneSite", entityId: id, ipAddress: ip(req) });
    return res.json({ success: true });
};

export const adminSaveProfile = async (req: HrmsRequest, res: Response) => {
    const empno = String(req.params.empNo);
    const emp = await prisma.employee.findUnique({ where: { EMPNO: empno }, select: { EMPNO: true, status: true, contractorId: true } });
    if (!emp || emp.status === "EXITED") return res.status(404).json({ success: false, message: "That employee was not found." });
    const enabled = req.body?.enabled === true;
    const method = req.body?.method === "LOCATION_ONLY" ? "LOCATION_ONLY" : "FACE";
    const wanted: string[] = Array.isArray(req.body?.siteIds) ? req.body.siteIds.map((x: unknown) => String(x)) : [];
    const real = wanted.length ? (await prisma.$queryRaw<{ id: string }[]>`select id from hr_phone_sites where id = any(${wanted})`).map((r) => r.id) : [];
    if (enabled && real.length === 0) return res.status(400).json({ success: false, message: "Choose at least one work site." });
    const prev = await pp.getProfile(empno);
    const dropFace = !enabled || method !== "FACE" || (prev && prev.method !== method);
    await prisma.$executeRaw`insert into hr_phone_profiles (employee_id, enabled, method, site_ids, updated_at) values (${empno}, ${enabled}, ${method}, ${real}, now())
        on conflict (employee_id) do update set enabled = ${enabled}, method = ${method}, site_ids = ${real}, updated_at = now(),
            template_enc = case when ${dropFace} then null else hr_phone_profiles.template_enc end,
            enrolled_at = case when ${dropFace} then null else hr_phone_profiles.enrolled_at end`;
    await AuditService.logAction({ userId: req.user?.id, action: `Phone punch: ${enabled ? "enabled" : "disabled"} (${method})`, moduleName: "Attendance", targetEmpno: empno, entityType: "PhonePunch", ipAddress: ip(req) });
    return res.json({ success: true });
};

/** HR, or the person's own department head, decides a punch the system could not confirm. */
export const decideFlagged = async (req: HrmsRequest, res: Response) => {
    const id = String(req.params.id);
    const decision = req.body?.decision === "APPROVED" ? "APPROVED" : req.body?.decision === "REJECTED" ? "DECLINED" : null;
    if (!decision) return res.status(400).json({ success: false, message: "Choose approve or decline." });
    const rows = await prisma.$queryRaw<{ id: string; employee_id: string; at: Date; result: string }[]>`select id, employee_id, at, result from hr_phone_punch_log where id = ${id}`;
    const row = rows[0];
    if (!row || row.result !== "FLAGGED") return res.status(404).json({ success: false, message: "That request was not found or is already decided." });
    const caller = me(req);
    const hr = (await usersHolding("attendance", "edit")).some((u) => u.employee_id === caller);
    const isHead = !hr && (await subordinatesOf(caller)).has(row.employee_id);
    if (!hr && !isHead) return res.status(403).json({ success: false, message: "Only HR or the person's department head can decide this." });
    if (caller === row.employee_id) return res.status(403).json({ success: false, message: "You cannot decide your own punch." });
    if (decision === "APPROVED") await pp.recordPunch(row.employee_id, row.at, "PHONE_APPROVED", `approved:${caller}`);
    await prisma.$executeRaw`update hr_phone_punch_log set result = ${decision === "APPROVED" ? "APPROVED" : "DECLINED"}, decided_by = ${caller}, decided_at = now() where id = ${id}`;
    await AuditService.logAction({ userId: req.user?.id, action: `Phone punch ${decision === "APPROVED" ? "approved" : "declined"}`, moduleName: "Attendance", targetEmpno: row.employee_id, entityType: "PhonePunch", entityId: id, ipAddress: ip(req) });
    return res.json({ success: true });
};
