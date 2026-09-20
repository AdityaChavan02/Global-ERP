import prisma from "../prisma/client";
import { AuditService } from "./audit.service";
import {
    startOfDay,
    isPunchInLate,
    isShortDay,
    computePenaltyForRedDay,
} from "./attendance.service";

/**
 * Biometric attendance ingestion (eSSL / ZKTeco ADMS "push" protocol).
 *
 * The office device posts punch events to POST /iclock/cdata as tab-
 * separated ATTLOG rows. This module:
 *   1. parses + stores each raw punch (hr_biometric_punches), idempotently;
 *   2. resolves the device enroll number -> Employee.EMPNO via
 *      hr_biometric_enrollments;
 *   3. folds each affected employee-day's punches into one
 *      hr_attendance_records row (first punch = punch-in, last = punch-out)
 *      and re-runs the late / short-hours / red-day / penalty calc that the
 *      self-service punch path uses.
 *
 * Everything here runs on the bypass Prisma client: the device cannot
 * authenticate, and the fold is a system side effect, not user data entry.
 */

export interface ParsedPunch {
    deviceUserId: string;
    punchAt: Date;
    deviceStatus: string | null;
    verifyMode: string | null;
    rawLine: string;
}

/**
 * Canonical form of a device enroll number so it lines up with an
 * Employee.EMPNO regardless of how it was typed on the device: trim, drop
 * inner whitespace, uppercase. `as 2124` / ` AS2124 ` -> `AS2124`. Applied
 * on every ingest path and every resolve so the stored value and the
 * lookup always match.
 */
export function normalizeCode(s: string): string {
    return (s ?? "").replace(/\s+/g, "").toUpperCase();
}

/**
 * Parse an ADMS ATTLOG body. Each line is tab-separated:
 *   PIN \t YYYY-MM-DD HH:MM:SS \t status \t verify \t workcode \t ...
 * Blank lines and malformed rows are skipped (logged by the caller).
 */
export function parseAttlogBody(body: string): { parsed: ParsedPunch[]; skipped: string[] } {
    const parsed: ParsedPunch[] = [];
    const skipped: string[] = [];
    for (const rawLine of body.split(/\r?\n/)) {
        const line = rawLine.trimEnd();
        if (!line.trim()) continue;
        const cols = line.split("\t");
        if (cols.length < 2) {
            skipped.push(line);
            continue;
        }
        const deviceUserId = normalizeCode(cols[0]);
        const punchAt = parseDeviceTimestamp(cols[1].trim());
        if (!deviceUserId || !punchAt) {
            skipped.push(line);
            continue;
        }
        parsed.push({
            deviceUserId,
            punchAt,
            deviceStatus: cols[2]?.trim() || null,
            verifyMode: cols[3]?.trim() || null,
            rawLine: line,
        });
    }
    return { parsed, skipped };
}

/**
 * The device sends local wall-clock time ("2026-09-08 09:03:00"), no zone.
 * Build a Date from the components in the server's local zone so it lines up
 * with the self-service path (which also works in server-local time against
 * the India-local shift policy times). Deployments run with TZ set to
 * Asia/Kolkata (see the biometric-attendance runbook).
 */
function parseDeviceTimestamp(s: string): Date | null {
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/);
    if (!m) return null;
    const [, y, mo, d, h, mi, sec] = m;
    const date = new Date(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(sec ?? "0"));
    return isNaN(date.getTime()) ? null : date;
}

export interface ParsedDeviceUser {
    deviceUserId: string;
    name: string | null;
    privilege: string | null;
    cardNo: string | null;
    rawLine: string;
}

/**
 * Parse an ADMS USERINFO / OPERLOG body for the device's user roster. The
 * device sends one line per enrolled user, each a run of `key=value` tokens
 * (tab- or space-separated) after a `USER` marker:
 *   USER PIN=AS2111 Name=John Doe Pri=0 Passwd= Card=0 Grp=1 TZ=...
 * Non-USER lines (OPLOG rows, fingerprint/face template blobs) are ignored.
 */
export function parseUserinfoBody(body: string): ParsedDeviceUser[] {
    const users: ParsedDeviceUser[] = [];
    for (const rawLine of body.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!/^USER\b/i.test(line)) continue;
        const rest = line.replace(/^USER\b[\s\t]*/i, "");
        // Split on tabs, or on " key=" boundaries so a name with spaces
        // ("Name=John Doe Pri=0") stays intact.
        const tokens = rest.includes("\t")
            ? rest.split("\t")
            : rest.split(/\s+(?=[A-Za-z][A-Za-z0-9_]*=)/);
        const kv: Record<string, string> = {};
        for (const t of tokens) {
            const eq = t.indexOf("=");
            if (eq === -1) continue;
            kv[t.slice(0, eq).trim().toLowerCase()] = t.slice(eq + 1).trim();
        }
        const deviceUserId = normalizeCode(kv.pin ?? kv.pin2 ?? "");
        if (!deviceUserId) continue;
        users.push({
            deviceUserId,
            name: kv.name?.trim() || null,
            privilege: kv.pri?.trim() || null,
            cardNo: kv.card && kv.card !== "0" ? kv.card.trim() : null,
            rawLine: line,
        });
    }
    return users;
}

/** Upsert the device's user roster (idempotent on serial + enroll number). */
export async function ingestDeviceUsers(params: {
    deviceSerial: string;
    users: ParsedDeviceUser[];
}): Promise<{ received: number; stored: number; updated: number }> {
    const { deviceSerial, users } = params;
    let stored = 0;
    let updated = 0;
    for (const u of users) {
        const existing = await prisma.biometricDeviceUser.findUnique({
            where: { deviceSerial_deviceUserId: { deviceSerial, deviceUserId: u.deviceUserId } },
        });
        if (existing) {
            await prisma.biometricDeviceUser.update({
                where: { id: existing.id },
                data: { name: u.name, privilege: u.privilege, cardNo: u.cardNo, rawLine: u.rawLine, lastSeenAt: new Date() },
            });
            updated++;
        } else {
            await prisma.biometricDeviceUser.create({
                data: { deviceSerial, deviceUserId: u.deviceUserId, name: u.name, privilege: u.privilege, cardNo: u.cardNo, rawLine: u.rawLine },
            });
            stored++;
        }
    }
    return { received: users.length, stored, updated };
}

/**
 * An attendance day runs 05:00 -> 05:00 India time, not midnight to
 * midnight. A punch before 05:00 counts toward the previous calendar day,
 * so an evening shift that clocks out at 02:00-03:00 stays on the day it
 * started rather than opening a phantom next-day record. Normal daytime
 * attendance is unaffected. Occasional overtime only; permanent night
 * shifts would need a per-employee shift profile.
 *
 * All the wall-clock reasoning here (this, the fold window, isPunchInLate)
 * runs in the server's local zone, which MUST be Asia/Kolkata - the same
 * assumption parseDeviceTimestamp() makes when it turns the device's
 * zone-less string into a Date. assertServerZoneIsIST() checks this at
 * startup so a mis-configured deployment fails loudly instead of silently
 * bucketing punches on the wrong day.
 */
export const ATTENDANCE_DAY_CUTOFF_HOUR = 5;

/** Warn hard if the server is not on India time - every day-boundary and
 *  late calc below would be wrong. Called from server bootstrap. */
export function assertServerZoneIsIST(): void {
    const offsetMin = -new Date().getTimezoneOffset(); // IST = +330
    if (offsetMin !== 330) {
        console.error(
            `[biometric] SERVER TIMEZONE IS NOT Asia/Kolkata (offset ${offsetMin} min, expected 330). ` +
            `Attendance day boundaries and late/short-hours flags will be WRONG. Set TZ=Asia/Kolkata.`,
        );
    }
}

/** Midnight of the attendance day this punch belongs to (05:00 cutoff). */
function attendanceDayStart(d: Date): Date {
    const s = new Date(d);
    s.setHours(0, 0, 0, 0);
    if (d.getHours() < ATTENDANCE_DAY_CUTOFF_HOUR) s.setDate(s.getDate() - 1);
    return s;
}

/** ISO key (attendance day) for grouping punches. */
function dateKey(d: Date): string {
    const s = attendanceDayStart(d);
    return `${s.getFullYear()}-${String(s.getMonth() + 1).padStart(2, "0")}-${String(s.getDate()).padStart(2, "0")}`;
}

export type ResolveClass = "matched" | "matched-inactive" | "unmatched";

/**
 * Map a device enroll number to an Employee.EMPNO.
 *   1. an explicit hr_biometric_enrollments override (device-specific wins
 *      over an "any device" row);
 *   2. otherwise a direct EMPNO == code match on an ACTIVE / ON_LEAVE
 *      employee - the agreed contract is that the device enroll id IS the
 *      EMPNO.
 * `employeeId` is null for anything not safe to attribute; `cls` says why
 * so a caller can still record the punch and flag it.
 */
export async function resolveEmployee(
    deviceSerial: string,
    deviceUserId: string,
): Promise<{ employeeId: string | null; cls: ResolveClass }> {
    const code = normalizeCode(deviceUserId);

    const overrides = await prisma.biometricEnrollment.findMany({
        where: { deviceUserId: code, isActive: true, deviceSerial: { in: [deviceSerial, ""] } },
    });
    const override = overrides.find((r) => r.deviceSerial === deviceSerial) ?? overrides[0];
    if (override) return { employeeId: override.employeeId, cls: "matched" };

    const emp = await prisma.employee.findFirst({
        where: { EMPNO: code, deletedAt: null },
        select: { EMPNO: true, status: true },
    });
    if (!emp) return { employeeId: null, cls: "unmatched" };
    if (emp.status === "EXITED") return { employeeId: null, cls: "matched-inactive" };
    return { employeeId: emp.EMPNO, cls: "matched" };
}

async function resolveEmployeeId(deviceSerial: string, deviceUserId: string): Promise<string | null> {
    return (await resolveEmployee(deviceSerial, deviceUserId)).employeeId;
}

export interface IngestResult {
    received: number;
    stored: number;
    duplicates: number;
    unmapped: number;
    skipped: number;
    foldedDays: number;
}

/**
 * Store a batch of punches and fold the affected employee-days. Idempotent:
 * the (deviceSerial, deviceUserId, punchAt) unique key means re-sent rows
 * (the device retries until it gets OK) are no-ops.
 */
export async function ingestPunches(params: {
    deviceSerial: string;
    events: ParsedPunch[];
    skipped?: string[];
    /** false = store raw punches but don't fold into attendance yet
     *  (device known but not activated by HR). Default true. */
    fold?: boolean;
}): Promise<IngestResult> {
    const { deviceSerial, events, skipped = [], fold = true } = params;
    let stored = 0;
    let duplicates = 0;
    let unmapped = 0;
    const affected = new Map<string, { employeeId: string; date: Date }>();

    for (const ev of events) {
        // Canonicalise the code here too - not every caller comes through
        // parseAttlogBody (the JSON re-import endpoint, tests).
        const deviceUserId = normalizeCode(ev.deviceUserId);
        if (!deviceUserId) continue;
        const employeeId = await resolveEmployeeId(deviceSerial, deviceUserId);
        if (!employeeId) unmapped++;

        const existing = await prisma.biometricPunch.findUnique({
            where: {
                deviceSerial_deviceUserId_punchAt: { deviceSerial, deviceUserId, punchAt: ev.punchAt },
            },
        });
        if (existing) {
            duplicates++;
            // A late enrollment can retro-resolve a previously unmapped punch.
            if (!existing.employeeId && employeeId) {
                await prisma.biometricPunch.update({ where: { id: existing.id }, data: { employeeId } });
                affected.set(`${employeeId}|${dateKey(ev.punchAt)}`, { employeeId, date: attendanceDayStart(ev.punchAt) });
            }
            continue;
        }

        await prisma.biometricPunch.create({
            data: {
                deviceSerial,
                deviceUserId,
                punchAt: ev.punchAt,
                deviceStatus: ev.deviceStatus,
                verifyMode: ev.verifyMode,
                employeeId,
                rawLine: ev.rawLine,
            },
        });
        stored++;
        if (employeeId) {
            affected.set(`${employeeId}|${dateKey(ev.punchAt)}`, { employeeId, date: attendanceDayStart(ev.punchAt) });
        }
    }

    // Phase 2: fold. The raw rows above are already durably stored, so a
    // fold failure here must NOT bubble up - the receiver would return 500,
    // the device would resend the whole batch forever, and reconcile()
    // will re-fold these days anyway.
    let foldedDays = 0;
    if (fold) {
        for (const { employeeId, date } of affected.values()) {
            try {
                await foldEmployeeDay(employeeId, date);
                foldedDays++;
            } catch (err) {
                console.error(`[biometric] fold failed for ${employeeId} ${date.toISOString().slice(0, 10)} (raw punches stored; reconcile will retry):`, err);
            }
        }
    }

    return {
        received: events.length,
        stored,
        duplicates,
        unmapped,
        skipped: skipped.length,
        foldedDays,
    };
}

/**
 * Collapse one employee-day's biometric punches into the
 * hr_attendance_records row: earliest punch = punch-in, latest = punch-out,
 * then re-run the same late / short / red-day / penalty rules as the
 * self-service path.
 *
 * Merge rules with an existing row:
 *   - a row already touched by a device is fully recomputed from punches;
 *   - a manual row is *augmented* - the device only widens the window
 *     (min punch-in, max punch-out) and the row becomes source = "mixed",
 *     so a manual correction is never silently thrown away.
 */
/** Policy lookups must never throw the receiver into a retry loop: if the
 * policy config is missing, fall back to the documented defaults. */
async function safe<T>(fn: () => Promise<T>, fallback: T, label: string): Promise<T> {
    try {
        return await fn();
    } catch (err) {
        console.error(`[biometric] policy calc "${label}" failed, using default ${JSON.stringify(fallback)}:`, err);
        return fallback;
    }
}

const BACKFILL_AGE_MS = 14 * 24 * 60 * 60 * 1000; // older than this = historical import/backlog, no retro penalty
const MAX_PLAUSIBLE_HOURS = 16;
const FUTURE_SKEW_MS = 2 * 60 * 1000;

export async function foldEmployeeDay(employeeId: string, day: Date): Promise<void> {
    const dayStart = startOfDay(day); // attendance-day midnight (the record's `date`)

    // Punch window for this attendance day: 05:00 that day -> 05:00 the next.
    const windowStart = new Date(dayStart);
    windowStart.setHours(ATTENDANCE_DAY_CUTOFF_HOUR, 0, 0, 0);
    const windowEnd = new Date(windowStart);
    windowEnd.setDate(windowEnd.getDate() + 1);

    const all = await prisma.biometricPunch.findMany({
        where: { employeeId, punchAt: { gte: windowStart, lt: windowEnd } },
        orderBy: { punchAt: "asc" },
    });
    if (all.length === 0) return;

    // A device clock running fast can push a punch into the future; keep it
    // on record but don't let it become the punch-out.
    const now = Date.now();
    const punches = all.filter((p) => p.punchAt.getTime() <= now + FUTURE_SKEW_MS);
    const hadFuturePunch = punches.length !== all.length;
    if (punches.length === 0) return;

    const deviceFirst = punches[0].punchAt;
    const deviceLast = punches[punches.length - 1].punchAt;

    const [existing, emp] = await Promise.all([
        prisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId, date: dayStart } } }),
        prisma.employee.findUnique({ where: { EMPNO: employeeId }, select: { status: true, exitDate: true } }),
    ]);

    const manualHadData = !!existing && existing.source === "manual" && (!!existing.punchIn || !!existing.punchOut);

    let punchIn = deviceFirst;
    let punchOut: Date | null = deviceLast > deviceFirst ? deviceLast : null;
    if (existing) {
        if (existing.punchIn && existing.punchIn < punchIn) punchIn = existing.punchIn;
        if (existing.punchOut && (!punchOut || existing.punchOut > punchOut)) punchOut = existing.punchOut;
    }

    const hoursWorked = punchOut ? (punchOut.getTime() - punchIn.getTime()) / 3_600_000 : null;

    // Historical day (backlog / import): record it, but never apply a
    // retroactive late / red-day penalty.
    const backfilled = dayStart.getTime() < now - BACKFILL_AGE_MS;

    const isLate = backfilled ? false : await safe(() => isPunchInLate(punchIn), false, "isPunchInLate");
    const isShortHours = backfilled || hoursWorked === null
        ? false
        : await safe(() => isShortDay(hoursWorked), false, "isShortDay");
    const isRedDay = isLate || isShortHours;
    const penalty = isRedDay
        ? await safe(() => computePenaltyForRedDay(employeeId, dayStart), "NONE" as const, "computePenaltyForRedDay")
        : "NONE";
    const source = manualHadData ? "mixed" : "device";

    // Flag the day for HR when it does not look like a clean in/out.
    const reasons: string[] = [];
    if (!punchOut) reasons.push("missing punch-out");
    else if (punches.length === 1) reasons.push("single scan");
    if (hoursWorked !== null && hoursWorked > MAX_PLAUSIBLE_HOURS) reasons.push(`implausible span (${hoursWorked.toFixed(1)}h)`);
    if (hadFuturePunch) reasons.push("future-dated punch ignored");
    if (emp?.status === "EXITED" || (emp?.exitDate && deviceFirst.getTime() > emp.exitDate.getTime())) {
        reasons.push("punch after employee exit");
    }
    const needsReview = reasons.length > 0;
    const reviewReason = needsReview ? reasons.join("; ") : null;

    const common = {
        punchIn, punchOut, hoursWorked, isLate, isShortHours, isRedDay, penalty,
        source, backfilled, needsReview, reviewReason, deviceSyncedAt: new Date(),
    };
    const saved = await prisma.attendanceRecord.upsert({
        where: { employeeId_date: { employeeId, date: dayStart } },
        create: { employeeId, date: dayStart, ...common },
        update: common,
    });

    await prisma.biometricPunch.updateMany({
        where: { id: { in: punches.map((p) => p.id) } },
        data: { processedAt: new Date() },
    });

    await AuditService.logAction({
        action: existing ? "Attendance folded from device (updated)" : "Attendance folded from device (created)",
        moduleName: "HRMS.Attendance",
        recordId: saved.id,
        targetEmpno: employeeId,
        newValue: { punchIn, punchOut, hoursWorked, isLate, isRedDay, penalty, source, backfilled, needsReview, reviewReason, punchCount: punches.length },
    });
}

/**
 * Re-resolve every unmapped punch (an enrollment added after the fact) and
 * re-fold every employee-day that has biometric punches in the given range.
 * Used by the "attendance reconcile" HR action and after a new enrollment.
 */
export async function reconcile(params: { from?: Date; to?: Date } = {}): Promise<{ reResolved: number; foldedDays: number }> {
    const where: { punchAt?: { gte?: Date; lt?: Date } } = {};
    if (params.from || params.to) {
        where.punchAt = {};
        // Widen by the day cutoff so a pre-05:00 punch that belongs to the
        // boundary attendance day is still picked up.
        if (params.from) {
            const start = startOfDay(params.from);
            start.setHours(ATTENDANCE_DAY_CUTOFF_HOUR, 0, 0, 0);
            where.punchAt.gte = start;
        }
        if (params.to) {
            const end = startOfDay(params.to);
            end.setDate(end.getDate() + 1);
            end.setHours(ATTENDANCE_DAY_CUTOFF_HOUR, 0, 0, 0);
            where.punchAt.lt = end;
        }
    }

    let reResolved = 0;
    const unmapped = await prisma.biometricPunch.findMany({ where: { ...where, employeeId: null } });
    for (const p of unmapped) {
        const employeeId = await resolveEmployeeId(p.deviceSerial, p.deviceUserId);
        if (employeeId) {
            await prisma.biometricPunch.update({ where: { id: p.id }, data: { employeeId } });
            reResolved++;
        }
    }

    const rows = await prisma.biometricPunch.findMany({
        where: { ...where, employeeId: { not: null } },
        select: { employeeId: true, punchAt: true },
    });
    const days = new Map<string, { employeeId: string; date: Date }>();
    for (const r of rows) {
        if (!r.employeeId) continue;
        days.set(`${r.employeeId}|${dateKey(r.punchAt)}`, { employeeId: r.employeeId, date: attendanceDayStart(r.punchAt) });
    }
    let foldedDays = 0;
    for (const { employeeId, date } of days.values()) {
        try {
            await foldEmployeeDay(employeeId, date);
            foldedDays++;
        } catch (err) {
            console.error(`[biometric] reconcile fold failed for ${employeeId} ${dateKey(date)}:`, err);
        }
    }

    return { reResolved, foldedDays };
}
