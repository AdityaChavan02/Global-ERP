import fs from "fs";
import prisma from "../prisma/client";
import { registerDailyJob } from "../services/scheduler";
import { PolicyConfigService } from "../services/policyConfig.service";
import { AuditService } from "../services/audit.service";
import { NotificationService } from "../services/notification.service";
import { clearAccessCache } from "../utils/areaAccess";
import { tellContact } from "../services/securityContact";

const day = () => new Date().toISOString().slice(0, 10);
const since = (minutes: number) => new Date(Date.now() - minutes * 60_000);

/** Looks at the last quarter hour of the audit trail and tells the security contact what deserves a look. */
export async function checkForTrouble(): Promise<void> {
    const failed = await prisma.auditLog.groupBy({ by: ["recordId"], where: { createdAt: { gte: since(15) }, action: { startsWith: "Sign-in refused" } }, _count: true });
    for (const f of failed.filter((x) => x._count >= 8)) {
        await tellContact({ title: "Repeated sign-in attempts", body: `${f._count} refused sign-ins for ${f.recordId} in 15 minutes.`, dedupeKey: `sec:fail:${f.recordId}:${day()}` });
    }
    const exports = await prisma.auditLog.groupBy({ by: ["userId"], where: { createdAt: { gte: since(15) }, moduleName: "Exports" }, _count: true });
    for (const e of exports.filter((x) => x._count >= 15)) {
        const who = e.userId ? await prisma.user.findUnique({ where: { id: e.userId }, select: { username: true } }) : null;
        await tellContact({ title: "Many downloads by one person", body: `${who?.username ?? "Someone"} exported or downloaded ${e._count} times in 15 minutes.`, dedupeKey: `sec:export:${e.userId}:${day()}` });
    }
    for (const row of await prisma.auditLog.findMany({ where: { createdAt: { gte: since(15) }, action: "Changed a person's access" }, select: { id: true, employeeName: true, targetEmpno: true } })) {
        await tellContact({ title: "Someone's access was changed", body: `${row.employeeName ?? "Someone"} changed the access of ${row.targetEmpno ?? "a login"}.`, dedupeKey: `sec:access:${row.id}`, severity: "info" });
    }
    try {
        const s = fs.statfsSync(process.env.LOCAL_STORAGE_ROOT || "/app/uploads/storage");
        const freeGb = (s.bavail * s.bsize) / 1024 ** 3;
        if (freeGb < 5) await tellContact({ title: "Storage is nearly full", body: `Only ${freeGb.toFixed(1)} GB is free where files are kept.`, dedupeKey: `sec:disk:${day()}` });
    } catch { /* not every platform reports it */ }
}

// Retention (owner's decision, 2026-11-28; a lawyer is to confirm). Nothing is removed while a legal hold is set.
const YEARS = (n: number) => new Date(new Date().setFullYear(new Date().getFullYear() - n));

export async function applyRetention(): Promise<void> {
    if (await PolicyConfigService.get<boolean>("retention.legal_hold")) return;
    const audit = await prisma.auditLog.deleteMany({ where: { createdAt: { lt: YEARS(8) } } });
    const punches = await prisma.biometricPunch.deleteMany({ where: { punchAt: { lt: YEARS(3) } } });
    const candidates = await prisma.recruitmentCandidate.deleteMany({
        where: { updatedAt: { lt: YEARS(1) }, employeeId: null, OR: [{ stage: { contains: "reject", mode: "insensitive" } }, { applicationDecision: { contains: "reject", mode: "insensitive" } }] },
    });
    if (audit.count || punches.count || candidates.count) {
        await AuditService.logAction({ action: "Retention: old records removed", moduleName: "Retention", newValue: { auditEntries: audit.count, punches: punches.count, rejectedCandidates: candidates.count } });
    }
}

/** Access given to one person on top of their role ends after 90 days; they are reminded ten days before. */
export async function expireExtraAccess(): Promise<void> {
    const soon = new Date(Date.now() + 10 * 86_400_000);
    const rows = await prisma.user.findMany({ where: { grantsExpireAt: { not: null, lt: soon } }, select: { id: true, employee_id: true, username: true, areaAccess: true, grantsExpireAt: true } });
    for (const u of rows) {
        const when = u.grantsExpireAt!.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
        if (u.grantsExpireAt! > new Date()) {
            if (u.employee_id) await NotificationService.send({ recipientEmployeeId: u.employee_id, type: "security_notice", title: "Your extra access ends soon", body: `It ends on ${when}. Ask for it to be renewed if you still need it.`, relatedEntityType: "Security", relatedEntityId: String(u.id), severity: "info", requiresAction: false, dedupeKey: `grants:soon:${u.id}:${when}` }).catch(() => undefined);
            await tellContact({ title: "Extra access ends soon", body: `${u.username}'s extra access ends on ${when}. Save it again in Access and Roles to renew it.`, dedupeKey: `grants:contact:${u.id}:${when}`, severity: "info" });
            continue;
        }
        await prisma.user.update({ where: { id: u.id }, data: { areaAccess: {}, grantsExpireAt: null } });
        clearAccessCache();
        await AuditService.logAction({ action: "Extra access ended after 90 days", moduleName: "AccessControl", targetEmpno: u.employee_id, previousValue: { grants: u.areaAccess } });
        await tellContact({ title: "Extra access ended", body: `${u.username}'s extra access ended after 90 days.`, dedupeKey: `grants:ended:${u.id}:${day()}` });
    }
}

export function registerSecurityJobs() {
    registerDailyJob({ name: "retention", run: applyRetention });
    registerDailyJob({ name: "extra-access-expiry", run: expireExtraAccess });
    setInterval(() => void checkForTrouble().catch((e) => console.error("[security] check failed:", e)), 10 * 60_000).unref();
}
