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
        const deviceUserId = cols[0].trim();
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
        const deviceUserId = (kv.pin ?? kv.pin2 ?? "").trim();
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
 * An attendance day runs 05:00 -> 05:00 (server-local), not midnight to
 * midnight. A punch before 05:00 counts toward the previous calendar day,
 * so an evening shift that clocks out at 02:00-03:00 stays on the day it
 * started rather than opening a phantom next-day record. Normal daytime
 * attendance is unaffected. Occasional overtime only; permanent night
 * shifts would need a per-employee shift profile.
 */
export const ATTENDANCE_DAY_CUTOFF_HOUR = 5;

/** Midnight of the attendance day this instant belongs to. */
function attendanceDayStart(d: Date): Date {
    const s = new Date(d);
    s.setHours(0, 0, 0, 0);
    if (d.getHours() < ATTENDANCE_DAY_CUTOFF_HOUR) s.setDate(s.getDate() - 1);
    return s;
}

/** ISO key (attendance day, server-local) for grouping punches. */
function dateKey(d: Date): string {
    const s = attendanceDayStart(d);
    return `${s.getFullYear()}-${String(s.getMonth() + 1).padStart(2, "0")}-${String(s.getDate()).padStart(2, "0")}`;
}

async function resolveEmployeeId(deviceSerial: string, deviceUserId: string): Promise<string | null> {
    const rows = await prisma.biometricEnrollment.findMany({
        where: { deviceUserId, isActive: true, deviceSerial: { in: [deviceSerial, ""] } },
    });
    // A device-specific mapping wins over the "any device" ("") one.
    const specific = rows.find((r) => r.deviceSerial === deviceSerial);
    return (specific ?? rows[0])?.employeeId ?? null;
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
}): Promise<IngestResult> {
    const { deviceSerial, events, skipped = [] } = params;
    let stored = 0;
    let duplicates = 0;
    let unmapped = 0;
    const affected = new Map<string, { employeeId: string; date: Date }>();

    for (const ev of events) {
        const employeeId = await resolveEmployeeId(deviceSerial, ev.deviceUserId);
        if (!employeeId) unmapped++;

        const existing = await prisma.biometricPunch.findUnique({
            where: {
                deviceSerial_deviceUserId_punchAt: {
                    deviceSerial,
                    deviceUserId: ev.deviceUserId,
                    punchAt: ev.punchAt,
                },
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
                deviceUserId: ev.deviceUserId,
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

    for (const { employeeId, date } of affected.values()) {
        await foldEmployeeDay(employeeId, date);
    }

    return {
        received: events.length,
        stored,
        duplicates,
        unmapped,
        skipped: skipped.length,
        foldedDays: affected.size,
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
export async function foldEmployeeDay(employeeId: string, day: Date): Promise<void> {
    const dayStart = startOfDay(day); // attendance-day midnight (the record's `date`)

    // Punch window for this attendance day: 05:00 that day -> 05:00 the next.
    const windowStart = new Date(dayStart);
    windowStart.setHours(ATTENDANCE_DAY_CUTOFF_HOUR, 0, 0, 0);
    const windowEnd = new Date(windowStart);
    windowEnd.setDate(windowEnd.getDate() + 1);

    const punches = await prisma.biometricPunch.findMany({
        where: { employeeId, punchAt: { gte: windowStart, lt: windowEnd } },
        orderBy: { punchAt: "asc" },
    });
    if (punches.length === 0) return;

    const deviceFirst = punches[0].punchAt;
    const deviceLast = punches[punches.length - 1].punchAt;

    const existing = await prisma.attendanceRecord.findUnique({
        where: { employeeId_date: { employeeId, date: dayStart } },
    });

    const manualHadData = !!existing && existing.source === "manual" && (!!existing.punchIn || !!existing.punchOut);

    let punchIn = deviceFirst;
    let punchOut: Date | null = deviceLast > deviceFirst ? deviceLast : null;
    if (existing) {
        if (existing.punchIn && existing.punchIn < punchIn) punchIn = existing.punchIn;
        if (existing.punchOut && (!punchOut || existing.punchOut > punchOut)) punchOut = existing.punchOut;
    }

    const isLate = await isPunchInLate(punchIn);
    const hoursWorked = punchOut ? (punchOut.getTime() - punchIn.getTime()) / 3_600_000 : null;
    const isShortHours = hoursWorked !== null ? await isShortDay(hoursWorked) : false;
    const isRedDay = isLate || isShortHours;
    const penalty = isRedDay ? await computePenaltyForRedDay(employeeId, dayStart) : "NONE";
    const source = manualHadData ? "mixed" : "device";

    const saved = await prisma.attendanceRecord.upsert({
        where: { employeeId_date: { employeeId, date: dayStart } },
        create: { employeeId, date: dayStart, punchIn, punchOut, hoursWorked, isLate, isShortHours, isRedDay, penalty, source, deviceSyncedAt: new Date() },
        update: { punchIn, punchOut, hoursWorked, isLate, isShortHours, isRedDay, penalty, source, deviceSyncedAt: new Date() },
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
        newValue: { punchIn, punchOut, hoursWorked, isLate, isRedDay, penalty, source, punchCount: punches.length },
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
    for (const { employeeId, date } of days.values()) {
        await foldEmployeeDay(employeeId, date);
    }

    return { reResolved, foldedDays: days.size };
}
