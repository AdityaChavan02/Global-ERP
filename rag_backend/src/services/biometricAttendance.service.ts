import { NotificationService } from "./notification.service";
import prisma from "../prisma/client";
import { attendanceChanged } from "./attendancePulse";
import { AuditService } from "./audit.service";
import { startOfDay } from "./attendance.service";
import { recomputePenalties, monthRangeOf, istDateKey, hoursBasedEmpnos } from "./attendancePenalty.service";
import { istMinutesOf } from "../utils/attendancePenaltyRules";
import { markPayrollDirty } from "./payrollRefreshQueue";
import { withdrawLeaveForWorkedDay } from "./leaveWorkedDay.service";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";
import { PolicyConfigService, overtimeMinimumMinutes } from "./policyConfig.service";
import { overtimeHoursForDay, overtimeAfterHours, istWeekday, parseFullOvertimeDays } from "../utils/payrollRules";
import { customShiftOf, nightArrivalFrom, setCustomShortfallMinutes } from "../utils/customShift";
import { shiftPunches, PunchMode, ChainOptions, pairing, setPairingLimits } from "../utils/punchPairing";
import { graceMinutesFor } from "./lateStay.service";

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
 * An attendance day's punch window is anchored to whatever shift the
 * employee is actually on that day, not a single fixed clock hour - that
 * fixed-hour design (05:00 -> 05:00 for everyone) is exactly what caused
 * the original day/night shift boundary bug: a night shift's punch-in
 * (e.g. 20:00) and punch-out (e.g. 08:00 the next morning) straddled the
 * old fixed cutoff and landed in two different "days", so the punch-out
 * was mistaken for a stray new punch-in instead of closing out the shift.
 *
 * Fix: resolveShiftForDay() looks up the employee's ShiftProfile for that
 * date (via ShiftAssignment, falling back to the org's default office
 * shift). The window is then anchored to THAT shift's own start hour when
 * it crosses midnight (so the full overnight span sits in one window), or
 * to the org's configurable attendanceDayCutoffHour otherwise (preserving
 * the old grace-period behaviour for day/office shifts with occasional
 * late-night overtime).
 *
 * Because grouping raw punches into a bucket has to happen before we know
 * which shift applies (chicken-and-egg), ingestPunches()/reconcile() mark
 * BOTH the punch's own calendar date and the day before as candidates to
 * (re)fold; foldEmployeeDay() then independently resolves the correct
 * window for each candidate date and only pulls punches that actually fall
 * inside it. Folding is an idempotent upsert, so refolding a date with no
 * punches in its real window is a no-op.
 *
 * All the wall-clock reasoning here runs in the server's local zone, which
 * MUST be Asia/Kolkata - the same assumption parseDeviceTimestamp() makes
 * when it turns the device's zone-less string into a Date.
 * assertServerZoneIsIST() checks this at startup so a mis-configured
 * deployment fails loudly instead of silently bucketing punches wrong.
 */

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

interface EffectiveShift {
    /** Real ShiftProfile.id, or null when falling back to the org's default office shift. */
    shiftProfileId: string | null;
    startTime: string; // "HH:mm"
    endTime: string;
    crossesMidnight: boolean;
    graceMinutes: number;
    minDailyHours: number;
}

/** Longest gap between a punch-in and its punch-out. A night shift is about 12 hours. */
const MAX_PUNCH_PAIR_GAP_MS = 18 * 3_600_000;

/**
 * Pairs one employee's punches in time order (in, out, in, out...). A pair belongs to
 * the India calendar day of its punch-in, so a night shift (in about 20:00, out the next
 * morning) belongs to the day it started. Returns the punches that belong to `dayKey`.
 */
export function ownPunchesForDay<T extends { punchAt: Date }>(punches: T[], dayKey: string): T[] {
    const sorted = [...punches].sort((a, b) => a.punchAt.getTime() - b.punchAt.getTime());
    const owned: T[] = [];
    const emit = (group: T[]) => {
        if (istDateKey(group[0].punchAt) === dayKey) owned.push(...group);
    };
    let open: T | null = null;
    for (const p of sorted) {
        if (!open) {
            open = p;
            continue;
        }
        if (p.punchAt.getTime() - open.punchAt.getTime() > MAX_PUNCH_PAIR_GAP_MS) {
            emit([open]);
            open = p;
            continue;
        }
        emit([open, p]);
        open = null;
    }
    if (open) emit([open]);
    return owned;
}

/** Scans closer together than this are one scan (a double tap on the device). */
/** A lone scan at or after this time of day (India) is the way out, not the way in. */
const LONE_SCAN_IS_OUT_FROM_MINUTES = 12 * 60;

/**
 * Punches for a day-shift employee (office, housekeeping, a custom day shift): the day's first scan
 * is the way in and the last is the way out, using only that India calendar day's scans, so a
 * scan on one day can never become the in or out of another day. A double tap counts once.
 * A lone scan from midday on is a way out with no way in (the way in stays blank), so a missing
 * morning scan can no longer turn the evening scan into a punch-in and push the next morning's
 * scan onto the day before.
 */
export function dayShiftPunches<T extends { punchAt: Date }>(
    punches: T[],
    dayKey: string,
): { all: T[]; inAt: T | null; outAt: T | null } {
    const sorted = punches
        .filter((p) => istDateKey(p.punchAt) === dayKey)
        .sort((a, b) => a.punchAt.getTime() - b.punchAt.getTime());
    const kept: T[] = [];
    for (const p of sorted) {
        const last = kept[kept.length - 1];
        if (last && p.punchAt.getTime() - last.punchAt.getTime() < pairing.dupMs) continue;
        kept.push(p);
    }
    if (kept.length === 0) return { all: [], inAt: null, outAt: null };
    if (kept.length === 1) {
        return istMinutesOf(kept[0].punchAt) >= LONE_SCAN_IS_OUT_FROM_MINUTES
            ? { all: kept, inAt: null, outAt: kept[0] }
            : { all: kept, inAt: kept[0], outAt: null };
    }
    return { all: kept, inAt: kept[0], outAt: kept[kept.length - 1] };
}

/** True for people who only work day shifts, so a lone evening scan is a way out and not a night-shift start. */
async function isDayShiftOnly(employeeId: string, dayStart: Date, arrival?: Date): Promise<boolean> {
    const emp = await prisma.employee.findUnique({
        where: { EMPNO: employeeId },
        select: { employeeClass: true, customShiftStart: true, customShiftEnd: true, contractorId: true, employmentType: true, department: true },
    });
    if (!emp) return false;
    const custom = customShiftOf(emp);
    // A custom day shift: arriving after that shift has ended is a night shift worked.
    if (custom) return !custom.crossesMidnight && !(arrival && istMinutesOf(arrival) >= nightArrivalFrom(custom));
    // Office and housekeeping staff work day shifts whatever department they sit in.
    if (emp.employeeClass === "OFFICE_STAFF" || emp.employeeClass === "HOUSEKEEPING") return true;
    const nightCapable =
        emp.employeeClass === "OPERATOR" ||
        emp.employmentType === "CONTRACTOR_LABOR" ||
        !!emp.contractorId ||
        ["Laser", "Machine Shop", "Lab"].includes(emp.department ?? "");
    if (nightCapable) return false;
    const rosterDate = new Date(Date.UTC(dayStart.getFullYear(), dayStart.getMonth(), dayStart.getDate()));
    const roster = await prisma.shiftAssignment.findUnique({
        where: { employeeId_date: { employeeId, date: rosterDate } },
        include: { shiftProfile: true },
    });
    return !(roster && roster.shiftProfile.crossesMidnight);
}

/** Shift times by class from Policy Configuration (24-hour HH:MM). */
async function classTimes(key: "office" | "housekeeping" | "operator_day" | "operator_night" | "contractor", fallback: [string, string]): Promise<{ start: string; end: string }> {
    const [s, e] = await Promise.all([
        PolicyConfigService.get<string>(`attendance.class.${key}.start_time`),
        PolicyConfigService.get<string>(`attendance.class.${key}.end_time`),
    ]);
    const ok = (v: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v ?? "");
    return { start: ok(s) ? s : fallback[0], end: ok(e) ? e : fallback[1] };
}

/** The least time worked that is a full day for a shift class, from Policy Configuration, as decimal hours. */
async function classFullDayHours(key: "office" | "housekeeping" | "operator_day" | "operator_night" | "contractor", fallback: string): Promise<number> {
    const v = await PolicyConfigService.get<string>(`attendance.class.${key}.full_day_min_time`).catch(() => fallback);
    const m = /^(\d{1,2}):([0-5]\d)$/.exec(String(v ?? ""));
    const [h, mm] = (m ? [m[1], m[2]] : fallback.split(":")).map(Number);
    return (h * 60 + mm) / 60;
}

/** Reads the custom-shift allowance from Policy Configuration so a changed setting applies at once. */
async function loadCustomShortfall(): Promise<void> {
    setCustomShortfallMinutes(await PolicyConfigService.get<number>("attendance.class.custom.full_day_shortfall_minutes").catch(() => 30));
    // Biometric Device settings: how scans are paired into shifts.
    const [dupSeconds, minHours, maxHours] = await Promise.all([
        PolicyConfigService.get<number>("biometric.duplicate_scan_seconds").catch(() => 180),
        PolicyConfigService.get<number>("biometric.min_shift_hours").catch(() => 4),
        PolicyConfigService.get<number>("biometric.max_shift_hours").catch(() => 16),
    ]);
    setPairingLimits({ dupSeconds, minHours, maxHours });
}

/** Contract workers, and company-payroll people paid on hours like them, are counted on hours worked: no minimum day. */
async function isHoursBased(employeeId: string): Promise<boolean> {
    const e = await prisma.employee.findUnique({ where: { EMPNO: employeeId }, select: { contractorId: true, employmentType: true } });
    if (e?.contractorId || e?.employmentType === "CONTRACTOR_LABOR") return true;
    return (await hoursBasedEmpnos()).has(employeeId);
}

/** The night shift profile used for a day that starts in the evening. */
async function nightShiftFor(): Promise<EffectiveShift> {
    const p = await prisma.shiftProfile.findFirst({ where: { crossesMidnight: true, isActive: true } });
    if (p) {
        return {
            shiftProfileId: p.id,
            startTime: p.startTime,
            endTime: p.endTime,
            crossesMidnight: p.crossesMidnight,
            graceMinutes: p.graceMinutes,
            minDailyHours: await classFullDayHours("operator_night", "11:30"),
        };
    }
    const nt = await classTimes("operator_night", ["20:00", "08:00"]);
    return { shiftProfileId: null, startTime: nt.start, endTime: nt.end, crossesMidnight: true, graceMinutes: 15, minDailyHours: await classFullDayHours("operator_night", "11:30") };
}

/** The employee's shift for `date` (calendar day the shift is considered to
 *  start on): an explicit roster entry (ShiftAssignment) if one exists,
 *  otherwise the org's configured default office shift. */
async function resolveShiftForDay(employeeId: string, date: Date, organizationId: string): Promise<EffectiveShift> {
    // Roster dates are calendar dates (DATE). `date` is India-midnight, which is the
    // previous day in UTC, so take its calendar day before looking up the roster.
    const rosterDate = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const assignment = await prisma.shiftAssignment.findUnique({
        where: { employeeId_date: { employeeId, date: rosterDate } },
        include: { shiftProfile: true },
    });
    if (assignment && assignment.shiftProfile.isActive) {
        const p = assignment.shiftProfile;
        return {
            shiftProfileId: p.id,
            startTime: p.startTime,
            endTime: p.endTime,
            crossesMidnight: p.crossesMidnight,
            graceMinutes: p.graceMinutes,
            minDailyHours: p.minDailyHours,
        };
    }

    // Custom class: HR set this person's own start and end time.
    const customEmp = await prisma.employee.findUnique({
        where: { EMPNO: employeeId },
        select: { employeeClass: true, customShiftStart: true, customShiftEnd: true },
    });
    const custom = customEmp ? customShiftOf(customEmp) : null;
    if (custom) {
        return {
            shiftProfileId: null,
            startTime: custom.startTime,
            endTime: custom.endTime,
            crossesMidnight: custom.crossesMidnight,
            graceMinutes: 15,
            minDailyHours: custom.minDailyHours,
        };
    }

    // Auto-detect night shift if employee punched in evening without morning punch
    if (await isNightRosterDay(employeeId, date)) {
        const nightProfile = await prisma.shiftProfile.findFirst({
            where: { crossesMidnight: true, isActive: true },
        });
        if (nightProfile) {
            return {
                shiftProfileId: nightProfile.id,
                startTime: nightProfile.startTime,
                endTime: nightProfile.endTime,
                crossesMidnight: nightProfile.crossesMidnight,
                graceMinutes: nightProfile.graceMinutes,
                minDailyHours: await classFullDayHours("operator_night", "11:30"),
            };
        }
        const nt = await classTimes("operator_night", ["20:00", "08:00"]);
        return {
            shiftProfileId: null,
            startTime: nt.start,
            endTime: nt.end,
            crossesMidnight: true,
            graceMinutes: 15,
            minDailyHours: await classFullDayHours("operator_night", "11:30"),
        };
    }

    // Query employee classification
    const emp = await prisma.employee.findUnique({
        where: { EMPNO: employeeId },
        select: { employmentType: true, contractorId: true, department: true, designation: true, employeeClass: true },
    });

    const isCompanyPayroll = !emp?.contractorId && emp?.employmentType !== "CONTRACTOR_LABOR";
    const employeeClass = emp?.employeeClass;
    const designationLower = (emp?.designation || "").toLowerCase();
    const isHeadOrManager = designationLower.includes("head") ||
                            designationLower.includes("incharge") ||
                            designationLower.includes("manager") ||
                            designationLower.includes("director") ||
                            designationLower.includes("engineer");

    // 1. Explicit Office Staff or Head/Incharge/Manager: 09:30 - 18:30 (minDailyHours = 8.75)
    if (employeeClass === "OFFICE_STAFF" || (isCompanyPayroll && isHeadOrManager && employeeClass !== "OPERATOR")) {
        const org = await prisma.organization.findUnique({
            where: { id: organizationId },
            select: {
                defaultShiftStartTime: true,
                defaultShiftEndTime: true,
                defaultGraceMinutes: true,
                defaultMinDailyHours: true,
            },
        });
        const ot = await classTimes("office", [org?.defaultShiftStartTime ?? "09:30", org?.defaultShiftEndTime ?? "18:30"]);
        return {
            shiftProfileId: null,
            startTime: ot.start,
            endTime: ot.end,
            crossesMidnight: false,
            graceMinutes: org?.defaultGraceMinutes ?? 15,
            minDailyHours: await classFullDayHours("office", "06:00"),
        };
    }

    // 2. Housekeeping: 08:00 - 16:00 (minDailyHours = 8.0)
    if (employeeClass === "HOUSEKEEPING" || designationLower.includes("housekeeping")) {
        const hk = await classTimes("housekeeping", ["08:00", "16:00"]);
        return {
            shiftProfileId: null,
            startTime: hk.start,
            endTime: hk.end,
            crossesMidnight: false,
            graceMinutes: 15,
            minDailyHours: await classFullDayHours("housekeeping", "08:00"),
        };
    }

    // 3. Operators: 08:00 - 20:00 (company operators minDailyHours = 8.5; contractor operators minDailyHours = 8.0)
    const isOperator = employeeClass === "OPERATOR" ||
        emp?.employmentType === "CONTRACTOR_LABOR" ||
        !!emp?.contractorId ||
        ["Laser", "Machine Shop", "Lab"].includes(emp?.department ?? "");

    if (isOperator) {
        const dayProfile = await prisma.shiftProfile.findFirst({
            where: { crossesMidnight: false, isActive: true, startTime: "08:00" },
        });
        const minHours = isCompanyPayroll ? await classFullDayHours("operator_day", "08:30") : await classFullDayHours("contractor", "08:00");
        const cls = await classTimes(isCompanyPayroll ? "operator_day" : "contractor", ["08:00", "20:00"]);
        return {
            shiftProfileId: dayProfile?.id ?? null,
            startTime: cls.start,
            endTime: cls.end,
            crossesMidnight: dayProfile?.crossesMidnight ?? false,
            graceMinutes: dayProfile?.graceMinutes ?? 15,
            minDailyHours: minHours,
        };
    }

    // 4. Default Office Staff: 09:30 - 18:30 (minDailyHours = 8.75)
    const org = await prisma.organization.findUnique({
        where: { id: organizationId },
        select: {
            defaultShiftStartTime: true,
            defaultShiftEndTime: true,
            defaultGraceMinutes: true,
            defaultMinDailyHours: true,
        },
    });
    const ot2 = await classTimes("office", [org?.defaultShiftStartTime ?? "09:30", org?.defaultShiftEndTime ?? "18:30"]);
    return {
        shiftProfileId: null,
        startTime: ot2.start,
        endTime: ot2.end,
        crossesMidnight: false,
        graceMinutes: org?.defaultGraceMinutes ?? 15,
        minDailyHours: await classFullDayHours("office", "06:00"),
    };
}

/** Hour-of-day (0-23) a "HH:mm" string starts at. */
function hourOf(hhmm: string): number {
    return Number(hhmm.split(":")[0]) || 0;
}

/** How long before a night shift's start its attendance day opens. Six hours
 *  (20:00 start -> window opens 14:00) keeps an early arrival and the morning
 *  punch-out inside the same attendance day. */
export const NIGHT_SHIFT_LEAD_MINUTES = 6 * 60;

/** Start of the attendance-day window for the calendar day `day` (its midnight).
 *  A night shift (crosses midnight) opens NIGHT_SHIFT_LEAD_MINUTES before its
 *  start, so 20:00-08:00 covers 14:00 on the day to 14:00 the next day. A day
 *  shift opens at the org's cutoff hour. Pure: no database access. */
export function attendanceWindowStart(day: Date, shift: { startTime: string; crossesMidnight: boolean }, cutoffHour: number): Date {
    const start = new Date(day);
    if (!shift.crossesMidnight) {
        start.setHours(cutoffHour, 0, 0, 0);
        return start;
    }
    const [h, m] = shift.startTime.split(":").map(Number);
    let minutes = h * 60 + m - NIGHT_SHIFT_LEAD_MINUTES;
    if (minutes < 0) {
        minutes += 24 * 60;
        start.setDate(start.getDate() - 1);
    }
    start.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
    return start;
}

/** The attendance-day window [start, end) for `date`: attendanceWindowStart
 *  plus exactly one day. */
/** A day that no longer has any punch in its window must not keep a device-made
 *  record from an earlier fold (it would show punches that now belong to another day).
 *  Manual and mixed records are never removed here. */
async function clearDeviceOnlyRecord(employeeId: string, dayStart: Date): Promise<void> {
    const existing = await prisma.attendanceRecord.findUnique({
        where: { employeeId_date: { employeeId, date: dayStart } },
    });
    if (existing && existing.source === "device") {
        await prisma.attendanceRecord.delete({ where: { id: existing.id } });
    }
}

/** True when the employee has an explicit roster row for this calendar day on a night shift,
 *  OR (if no roster row exists) their punches on this day start in the evening (night shift). */
async function isNightRosterDay(employeeId: string, day: Date): Promise<boolean> {
    const rosterDate = new Date(Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()));
    const row = await prisma.shiftAssignment.findUnique({
        where: { employeeId_date: { employeeId, date: rosterDate } },
        include: { shiftProfile: true },
    });
    if (row) return row.shiftProfile.crossesMidnight;
    if (await isDayShiftOnly(employeeId, day)) return false;

    // Fallback: auto-detect from punches for this employee on this calendar day in IST (UTC+5:30).
    // An employee starting a night shift arrives in the evening (~17:00-23:59 IST = 11:30-18:29 UTC)
    // and has NO morning shift punch (05:00-14:00 IST = 23:30 D-1 to 08:30 D UTC).
    const calYear = day.getFullYear();
    const calMonth = day.getMonth();
    const calDate = day.getDate();
    const morningStart = new Date(Date.UTC(calYear, calMonth, calDate - 1, 23, 30, 0));
    const morningEnd   = new Date(Date.UTC(calYear, calMonth, calDate, 8, 30, 0));
    const eveningStart = new Date(Date.UTC(calYear, calMonth, calDate, 11, 30, 0));
    const eveningEnd   = new Date(Date.UTC(calYear, calMonth, calDate, 18, 30, 0));

    const eveningPunch = await prisma.biometricPunch.findFirst({
        where: { employeeId, punchAt: { gte: eveningStart, lt: eveningEnd } },
    });
    if (!eveningPunch) return false;

    const morningPunch = await prisma.biometricPunch.findFirst({
        where: { employeeId, punchAt: { gte: morningStart, lt: morningEnd } },
    });
    return !morningPunch;
}

/** Where an attendance day starts for this employee:
 *  - a night-shift day opens NIGHT_SHIFT_LEAD_MINUTES before its 20:00 start (14:00);
 *  - a day after a night-shift day opens at 12:00, so the morning punch-out is the night's;
 *  - any other day opens at the org cutoff hour (05:00). */
async function dayStartFor(employeeId: string, day: Date, cutoffHour: number): Promise<Date> {
    if (await isNightRosterDay(employeeId, day)) {
        return attendanceWindowStart(day, { startTime: "20:00", crossesMidnight: true }, cutoffHour);
    }
    const prev = new Date(day);
    prev.setDate(prev.getDate() - 1);
    const start = new Date(day);
    start.setHours(await isNightRosterDay(employeeId, prev) ? 12 : cutoffHour, 0, 0, 0);
    return start;
}

async function windowForDay(date: Date, shift: EffectiveShift, organizationId: string): Promise<{ start: Date; end: Date }> {
    const cutoffHour = shift.crossesMidnight ? 0 : await getAttendanceDayCutoffHour(organizationId);
    const start = attendanceWindowStart(date, shift, cutoffHour);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    return { start, end };
}

const cutoffHourCache = new Map<string, number>();
async function getAttendanceDayCutoffHour(organizationId: string): Promise<number> {
    if (cutoffHourCache.has(organizationId)) return cutoffHourCache.get(organizationId)!;
    const org = await prisma.organization.findUnique({ where: { id: organizationId }, select: { attendanceDayCutoffHour: true } });
    const hour = org?.attendanceDayCutoffHour ?? 5;
    cutoffHourCache.set(organizationId, hour);
    return hour;
}

/** ISO key for a plain calendar date (no shift/cutoff reasoning - just
 *  grouping candidate dates for the refold pass). */
function calendarDateKey(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Late = punched in after the shift's own start time + its grace period.
 *  The shift always starts on `dayStart`'s calendar date, whether or not
 *  it crosses midnight (only the END spills into the next day). */
function isPunchInLateForShift(punchIn: Date, dayStart: Date, shift: EffectiveShift, extraGraceMinutes = 0): boolean {
    const istPunch = new Date(punchIn.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
    const punchHour = istPunch.getHours();
    const punchMinute = istPunch.getMinutes();
    const [h, m] = shift.startTime.split(":").map(Number);

    let punchTotalMin = punchHour * 60 + punchMinute;
    let shiftTotalMin = h * 60 + m;

    if (shift.crossesMidnight && punchHour < 12) {
        punchTotalMin += 24 * 60;
    }

    return punchTotalMin > (shiftTotalMin + shift.graceMinutes + extraGraceMinutes);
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

    // Directors' internal keys (DIR series) are not device numbers, so a punch is never matched to them by number alone.
    if (/^DIR\d+$/.test(code)) return { employeeId: null, cls: "unmatched" };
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
    const markCandidates = (employeeId: string, punchAt: Date) => {
        // The punch's own calendar day, and the day before - one of the two
        // is guaranteed to be the real attendance day regardless of which
        // shift the employee turns out to be on (see comment above resolveShiftForDay).
        const today = startOfDay(punchAt);
        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);
        affected.set(`${employeeId}|${calendarDateKey(today)}`, { employeeId, date: today });
        affected.set(`${employeeId}|${calendarDateKey(yesterday)}`, { employeeId, date: yesterday });
    };

    // What is already stored is looked up once for the whole batch, so a re-sent punch costs nothing further: no
    // matching of the person, no write, no recalculation.
    const times = events.map((e) => e.punchAt.getTime());
    const stored_ = times.length
        ? await prisma.biometricPunch.findMany({
            where: { deviceSerial, punchAt: { gte: new Date(Math.min(...times)), lte: new Date(Math.max(...times)) } },
            select: { id: true, deviceUserId: true, punchAt: true, employeeId: true },
        })
        : [];
    const known = new Map(stored_.map((p) => [`${p.deviceUserId}|${p.punchAt.getTime()}`, p]));
    const resolved = new Map<string, string | null>();

    for (const ev of events) {
        // Canonicalise the code here too - not every caller comes through
        // parseAttlogBody (the JSON re-import endpoint, tests).
        const deviceUserId = normalizeCode(ev.deviceUserId);
        if (!deviceUserId) continue;
        const key = `${deviceUserId}|${ev.punchAt.getTime()}`;
        const existing = known.get(key);
        if (existing?.employeeId) { duplicates++; continue; }

        // One lookup per person per batch: a replayed history repeats the same few codes hundreds of times.
        let employeeId = resolved.get(deviceUserId);
        if (employeeId === undefined) { employeeId = await resolveEmployeeId(deviceSerial, deviceUserId); resolved.set(deviceUserId, employeeId); }
        if (!employeeId) unmapped++;

        if (existing) {
            duplicates++;
            // A late enrollment can retro-resolve a previously unmapped punch.
            if (!existing.employeeId && employeeId) {
                await prisma.biometricPunch.update({ where: { id: existing.id }, data: { employeeId } });
                markCandidates(employeeId, ev.punchAt);
            }
            continue;
        }

        known.set(key, { id: "", deviceUserId, punchAt: ev.punchAt, employeeId: employeeId ?? null });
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
            markCandidates(employeeId, ev.punchAt);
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

/** The shift's start and end as moments on the given attendance day (a night shift ends the next morning). */
function shiftWindowOn(dayStart: Date, shift: { startTime: string; endTime: string; crossesMidnight: boolean }): { shiftStart: Date; shiftEnd: Date } {
    const minutes = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + (m || 0); };
    const start = minutes(shift.startTime);
    let end = minutes(shift.endTime);
    if (shift.crossesMidnight || end <= start) end += 24 * 60;
    return { shiftStart: new Date(dayStart.getTime() + start * 60_000), shiftEnd: new Date(dayStart.getTime() + end * 60_000) };
}

/**
 * Works the overtime of saved days out again under the current rule. Older days were counted from hours worked, which
 * paid for early arrival too. Only people switched on for overtime are touched, and only that one figure changes.
 */
const fullOvertimeDays = async () => parseFullOvertimeDays(await PolicyConfigService.get<string>("payroll.overtime.full_days").catch(() => ""));

const overtimeDone = new Map<string, { stamp: string; at: number }>();
/** Everything the stored overtime of a period depends on, read in one go. */
async function overtimeStamp(employeeIds: string[], from: Date, to: Date): Promise<string> {
    const [days, people, rosters, rules] = await Promise.all([
        prisma.attendanceRecord.aggregate({ where: { employeeId: { in: employeeIds }, date: { gte: from, lte: to } }, _count: true, _max: { updatedAt: true } }),
        prisma.employee.findMany({ where: { EMPNO: { in: employeeIds } }, orderBy: { EMPNO: "asc" }, select: { EMPNO: true, overtimeEligible: true, overtimeThresholdHours: true, shiftPattern: true, employeeClass: true, customShiftStart: true, customShiftEnd: true } }),
        prisma.shiftAssignment.findMany({ where: { employeeId: { in: employeeIds }, date: { gte: from, lte: to } }, orderBy: { id: "asc" }, select: { id: true, shiftProfileId: true } }),
        Promise.all([overtimeMinimumMinutes(), PolicyConfigService.get<string>("payroll.overtime.full_days")]),
    ]);
    return JSON.stringify([days._count, days._max.updatedAt, people, rosters, rules]);
}

// ponytail: remembered per server instance; the ten-minute limit covers a shift profile's own times being edited.
export async function refreshOvertime(employeeIds: string[], from: Date, to: Date): Promise<void> {
    const key = `${from.toISOString()}|${to.toISOString()}|${[...employeeIds].sort().join()}`;
    const seen = overtimeDone.get(key);
    if (seen && Date.now() - seen.at < 10 * 60_000 && seen.stamp === (await overtimeStamp(employeeIds, from, to))) return;
    await reworkOvertime(employeeIds, from, to);
    overtimeDone.set(key, { stamp: await overtimeStamp(employeeIds, from, to), at: Date.now() });
}

async function reworkOvertime(employeeIds: string[], from: Date, to: Date): Promise<void> {
    const minimumMinutes = await overtimeMinimumMinutes();
    const fullDays = await fullOvertimeDays();
    const people = await prisma.employee.findMany({ where: { EMPNO: { in: employeeIds }, overtimeEligible: true, NOT: { shiftPattern: "DOUBLE" } }, select: { EMPNO: true, overtimeThresholdHours: true, organizationId: true } });
    for (const p of people) {
        const rows = await prisma.attendanceRecord.findMany({ where: { employeeId: p.EMPNO, date: { gte: from, lte: to }, punchIn: { not: null } }, select: { id: true, date: true, punchIn: true, punchOut: true, punchOut2: true, hoursWorked: true, overtimeHours: true } });
        for (const r of rows) {
            const dayStart = startOfDay(r.date);
            let shift = await resolveShiftForDay(p.EMPNO, dayStart, p.organizationId ?? DEFAULT_ORG_ID);
            if (istMinutesOf(r.punchIn!) >= 15 * 60 && !(await isDayShiftOnly(p.EMPNO, dayStart, r.punchIn!))) shift = await nightShiftFor();
            const hours = fullDays.get(p.EMPNO) === istWeekday(dayStart)
                ? overtimeHoursForDay({ minimumMinutes, eligible: true, thresholdHours: 0.0001, hoursWorked: r.hoursWorked })
                : overtimeAfterHours({ minimumMinutes, eligible: true, thresholdHours: p.overtimeThresholdHours, ...shiftWindowOn(dayStart, shift), punchOut: r.punchOut2 ?? r.punchOut });
            if (Math.abs(hours - (r.overtimeHours ?? 0)) > 0.001) await prisma.attendanceRecord.update({ where: { id: r.id }, data: { overtimeHours: hours } });
        }
    }
}

/**
 * Judges a saved day again from the punch-in and punch-out it holds now (after a correction by hand
 * or a reconcile). A day that starts in the evening is a night shift, so arriving before 20:00 plus
 * grace is on time. Without this a corrected day kept the late flag of the scan it replaced.
 */
export async function reassessRecord(employeeId: string, day: Date): Promise<void> {
    await loadCustomShortfall();
    const dayStart = startOfDay(day);
    const rec = await prisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId, date: dayStart } } });
    if (!rec || !rec.punchIn) return;
    const emp = await prisma.employee.findUnique({ where: { EMPNO: employeeId }, select: { organizationId: true } });
    let shift = await resolveShiftForDay(employeeId, dayStart, emp?.organizationId ?? DEFAULT_ORG_ID);
    if (istMinutesOf(rec.punchIn) >= 15 * 60 && !(await isDayShiftOnly(employeeId, dayStart, rec.punchIn))) shift = await nightShiftFor();
    const span = (a: Date | null, b: Date | null) => (a && b ? (b.getTime() - a.getTime()) / 3_600_000 : 0);
    const total = span(rec.punchIn, rec.punchOut) + span(rec.punchIn2, rec.punchOut2);
    const hoursWorked = total > 0 ? total : rec.hoursWorked;
    const backfilled = dayStart.getTime() < Date.now() - BACKFILL_AGE_MS;
    const lateStayGrace = await graceMinutesFor(employeeId, dayStart.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })).catch(() => 0);
    const isLate = backfilled ? false : isPunchInLateForShift(rec.punchIn, dayStart, shift, lateStayGrace);
    const isShortHours = backfilled || hoursWorked === null || (await isHoursBased(employeeId)) ? false : hoursWorked < shift.minDailyHours;
    const isRedDay = isLate || isShortHours;
    if (isLate === rec.isLate && isShortHours === rec.isShortHours && isRedDay === rec.isRedDay && backfilled === rec.backfilled) return;
    await prisma.attendanceRecord.update({
        where: { id: rec.id },
        data: { isLate, isShortHours, isRedDay, backfilled, hoursWorked, shiftProfileId: shift.shiftProfileId },
    });
    await recomputePenalties([employeeId], monthRangeOf(dayStart));
    attendanceChanged();
}


const directionCache = new Map<string, { at: number; sends: boolean }>();
/**
 * True when this terminal has ever reported a check-out key (status 1 or 5) in the last 60 days. Its status 0 then
 * really means "check in" (the key was pressed); a terminal that sends 0 for every scan says nothing about direction.
 */
async function deviceSendsDirection(serial: string): Promise<boolean> {
    const hit = directionCache.get(serial);
    if (hit && Date.now() - hit.at < 10 * 60_000) return hit.sends;
    const n = await prisma.biometricPunch.count({ where: { deviceSerial: serial, deviceStatus: { in: ["1", "5"] }, punchAt: { gte: new Date(Date.now() - 60 * 86_400_000) } } });
    directionCache.set(serial, { at: Date.now(), sends: n > 0 });
    return n > 0;
}

const stateCache = new Map<string, { at: number; holds: boolean }>();
/**
 * Two formats arrive from the same terminal. Sent by the terminal itself (more than four columns): the punch state
 * (0 in, 1 out, 4 overtime in, 5 overtime out) is the status, and the next column says how the person was recognised.
 * Read by the office punch agent (four columns): the status is always 0 and the state is filed in that next column.
 */
export const fromTerminalItself = (rawLine: string | null | undefined): boolean => (rawLine ?? "").split("\t").length > 4;

/** True when the agent's lines from this terminal carry the state: only state values there, with both 0 and 1 among them. */
async function verifyHoldsState(serial: string): Promise<boolean> {
    if ((await PolicyConfigService.get<boolean>("biometric.read_punch_state").catch(() => true)) === false) return false;
    const hit = stateCache.get(serial);
    if (hit && Date.now() - hit.at < 10 * 60_000) return hit.holds;
    const since = new Date(Date.now() - 60 * 86_400_000);
    const rows = await prisma.$queryRaw<{ v: string | null }[]>`
        SELECT DISTINCT verify_mode AS v FROM hr_biometric_punches
        WHERE device_serial = ${serial} AND punch_at >= ${since} AND array_length(string_to_array(raw_line, E'\t'), 1) <= 4`;
    const seen = rows.map((r) => r.v).filter((v): v is string => v !== null);
    const holds = seen.includes("0") && seen.includes("1") && seen.every((v) => ["0", "1", "4", "5"].includes(v));
    stateCache.set(serial, { at: Date.now(), holds });
    return holds;
}

/** The way in or out the person chose, when the scan carries it: the phone buttons, or a terminal's In/Out keys. */
export function directionOf(p: { verifyMode: string | null; deviceStatus: string | null; rawLine?: string | null }, deviceSendsKeys: boolean, stateInVerify = false): "IN" | "OUT" | undefined {
    if (stateInVerify && !p.verifyMode?.startsWith("PHONE") && !fromTerminalItself(p.rawLine)) {
        if (p.verifyMode === "0" || p.verifyMode === "4") return "IN";
        if (p.verifyMode === "1" || p.verifyMode === "5") return "OUT";
    }
    const st = p.deviceStatus;
    if (p.verifyMode?.startsWith("PHONE")) return st === "0" ? "IN" : st === "1" ? "OUT" : undefined;
    if (st === "1" || st === "5") return "OUT";
    if (st === "4") return "IN";
    if (st === "0" && deviceSendsKeys) return "IN";
    return undefined;
}

export async function askHeadToReview(employeeId: string, day: string, doubt: string, recordId: string): Promise<void> {
    const { resolveApproverCandidates } = await import("./approvalWorkflow.service");
    const [heads, emp] = await Promise.all([
        resolveApproverCandidates(employeeId, "MANAGER"),
        prisma.employee.findUnique({ where: { EMPNO: employeeId }, select: { name: true } }),
    ]);
    for (const head of heads.filter((h) => h !== employeeId)) {
        await NotificationService.send({
            recipientEmployeeId: head, type: "punch_review", severity: "warning", requiresAction: true,
            title: `Check punches: ${emp?.name?.trim() ?? employeeId}, ${day.split("-").reverse().join("/")}`,
            body: doubt, relatedEntityType: "AttendanceRecord", relatedEntityId: recordId, dedupeKey: `punch-review:${employeeId}:${day}`,
        });
    }
}

export async function foldEmployeeDay(employeeId: string, day: Date): Promise<void> {
    await loadCustomShortfall();
    const dayStart = startOfDay(day); // attendance-day midnight (the record's `date`)

    const empForOrg = await prisma.employee.findUnique({ where: { EMPNO: employeeId }, select: { organizationId: true } });
    const organizationId = empForOrg?.organizationId ?? DEFAULT_ORG_ID;
    const shift = await resolveShiftForDay(employeeId, dayStart, organizationId);
    // Each attendance day owns the time from its own start up to the next day's
    // start, so no punch is counted on two days (a night worker's morning
    // punch-out belongs to the night, not to the next day).
    // Punches are paired in time order (in, out, in, out) and a pair belongs to the day
    // of its punch-in. A night shift (in about 20:00, out next morning) belongs to the
    // day it started; a day shift stays on its own day, whatever the roster says.
    const fromAt = new Date(dayStart.getTime() - 72 * 3_600_000);
    const toAt = new Date(dayStart.getTime() + 48 * 3_600_000);
    const stored = await prisma.biometricPunch.findMany({
        where: { employeeId, punchAt: { gte: fromAt, lt: toAt } },
        orderBy: { punchAt: "asc" },
    });
    // Only a phone punch carries a direction the person chose; a terminal's own code is not reliable.
    const trustedDevices = new Set<string>();
    const stateDevices = new Set<string>();
    for (const serial of new Set(stored.map((p) => p.deviceSerial))) { if (await deviceSendsDirection(serial)) trustedDevices.add(serial); if (await verifyHoldsState(serial)) stateDevices.add(serial); }
    const raw = stored.map((p) => ({
        ...p,
        dir: directionOf(p, trustedDevices.has(p.deviceSerial), stateDevices.has(p.deviceSerial)),
    }));
    const patternRow = await prisma.employee.findUnique({ where: { EMPNO: employeeId }, select: { shiftPattern: true } });
    const isDouble = patternRow?.shiftPattern === "DOUBLE";
    const dayOnly = !isDouble && (await isDayShiftOnly(employeeId, dayStart));
    const mode: PunchMode = isDouble ? "DOUBLE" : dayOnly ? "DAY" : "AUTO";
    let chainRaw = raw;
    const chain: ChainOptions = {};
    if (mode === "AUTO") {
        // Read back far enough to find where a run of shifts starts, and use the roster and approved corrections as anchors.
        const back = new Date(dayStart.getTime() - 45 * 86_400_000);
        const older = await prisma.biometricPunch.findMany({ where: { employeeId, punchAt: { gte: back, lt: fromAt } }, orderBy: { punchAt: "asc" } });
        chainRaw = [...older.map((p) => ({ ...p, dir: directionOf(p, trustedDevices.has(p.deviceSerial), stateDevices.has(p.deviceSerial)) })), ...raw];
        const rosterRows = await prisma.shiftAssignment.findMany({
            where: { employeeId, date: { gte: new Date(back.getTime() - 86_400_000), lte: new Date(dayStart.getTime() + 2 * 86_400_000) } },
            select: { date: true, shiftProfile: { select: { crossesMidnight: true } } },
        });
        chain.nightDays = new Set(rosterRows.filter((r) => r.shiftProfile.crossesMidnight).map((r) => r.date.toISOString().slice(0, 10)));
        chain.dayDays = new Set(rosterRows.filter((r) => !r.shiftProfile.crossesMidnight).map((r) => r.date.toISOString().slice(0, 10)));
        const fixes = await prisma.attendanceRegularisation.findMany({
            where: { employeeId, status: "APPROVED", reversedAt: null, date: { gte: back, lte: new Date(dayStart.getTime() + 2 * 86_400_000) }, requestedPunchIn: { not: null }, requestedPunchOut: { not: null } },
            select: { requestedPunchIn: true, requestedPunchOut: true },
        });
        chain.consumed = fixes.map((f) => {
            let to = f.requestedPunchOut!;
            if (to.getTime() <= f.requestedPunchIn!.getTime()) to = new Date(to.getTime() + 24 * 3_600_000);
            return { from: new Date(f.requestedPunchIn!.getTime() - 30 * 60_000), to: new Date(to.getTime() + 45 * 60_000) };
        });
    }
    // From this date the key pressed decides; earlier days keep the reading by times (policy "biometric.follow_key_from").
    chain.timesOnly = istDateKey(dayStart) < ((await PolicyConfigService.get<string>("biometric.follow_key_from").catch(() => null)) ?? "2026-12-11");
    const dayRes = shiftPunches(chainRaw, istDateKey(dayStart), mode, chain);
    const all = dayRes.all;
    const pair1 = dayRes.pairs[0] ?? { inAt: null, outAt: null };
    const pair2 = dayRes.pairs[1] ?? null;
    if (all.length === 0) {
        await clearDeviceOnlyRecord(employeeId, dayStart);
        await reassessRecord(employeeId, dayStart);
        return;
    }

    // A device clock running fast can push a punch into the future; keep it
    // on record but don't let it become the punch-out.
    const now = Date.now();
    const punches = all.filter((p) => p.punchAt.getTime() <= now + FUTURE_SKEW_MS);
    const hadFuturePunch = punches.length !== all.length;
    if (punches.length === 0) {
        await clearDeviceOnlyRecord(employeeId, dayStart);
        return;
    }

    const deviceFirst = punches[0].punchAt;
    const deviceLast = punches[punches.length - 1].punchAt;
    // A day that starts in the evening is a night shift: judge lateness and hours against it.
    // (Never for day-shift staff: their lone evening scan is a way out with no way in.)
    // An approved correction is what the person worked: it wins over the scans, so a later re-read cannot undo it.
    const approved = await prisma.attendanceRegularisation.findFirst({
        where: { employeeId, date: dayStart, status: "APPROVED", reversedAt: null },
        orderBy: [{ decidedAt: "desc" }, { createdAt: "desc" }],
        select: { requestedPunchIn: true, requestedPunchOut: true, clearPunchIn: true, clearPunchOut: true },
    });
    const fixedIn = approved?.requestedPunchIn ?? null;
    let fixedOut = approved?.requestedPunchOut ?? null;
    const arrivalAt = fixedIn ?? pair1.inAt?.punchAt ?? null;
    if (fixedOut && (fixedIn ?? pair1.inAt?.punchAt) && fixedOut.getTime() <= (fixedIn ?? pair1.inAt!.punchAt).getTime()) {
        fixedOut = new Date(fixedOut.getTime() + 24 * 3_600_000); // a night shift ends the next morning
    }
    const evening = !!arrivalAt && istMinutesOf(arrivalAt) >= 15 * 60;
    const nightWorked = evening && (mode === "AUTO" || (mode === "DAY" && !(await isDayShiftOnly(employeeId, dayStart, arrivalAt!))));
    const shiftForDay = nightWorked ? await nightShiftFor() : shift;
    // Day-shift staff: the in and out come from the day's own scans; the in is blank when only an evening scan exists.
    const noMorningScan = !pair1.inAt && !!pair1.outAt;

    const [existing, emp] = await Promise.all([
        prisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId, date: dayStart } } }),
        prisma.employee.findUnique({
            where: { EMPNO: employeeId },
            select: { status: true, exitDate: true, overtimeEligible: true, overtimeThresholdHours: true },
        }),
    ]);

    const manualHadData = !!existing && existing.source === "manual" && (!!existing.punchIn || !!existing.punchOut);
    const source = manualHadData || !!approved || existing?.source === "mixed" ? "mixed" : "device";

    const futureCut = now + FUTURE_SKEW_MS;
    const okTime = (p: { punchAt: Date } | null) => (p && p.punchAt.getTime() <= futureCut ? p.punchAt : null);
    let punchIn: Date | null = okTime(pair1.inAt);
    let punchOut: Date | null = okTime(pair1.outAt);
    const punchIn2: Date | null = pair2 ? okTime(pair2.inAt) : null;
    const punchOut2: Date | null = pair2 ? okTime(pair2.outAt) : null;
    // Keep an existing punch only when a person entered it by hand: a device row
    // is recomputed from the punches on every fold, so an old value from a wrong
    // window must not survive (that stale merge put morning punch-outs on day rows).
    if (existing && (existing.source === "manual" || existing.source === "mixed")) {
        if (existing.punchIn && (!punchIn || existing.punchIn < punchIn)) punchIn = existing.punchIn;
        if (existing.punchOut && (!punchOut || existing.punchOut > punchOut)) punchOut = existing.punchOut;
    }
    if (fixedIn) punchIn = fixedIn;
    else if (approved?.clearPunchIn) punchIn = null; // a time removed by an approved correction stays removed
    if (fixedOut) punchOut = fixedOut;
    else if (approved?.clearPunchOut) punchOut = null;

    // Hours are the time actually between the way in and the way out of each pair (never first scan to last scan).
    const span = (a: Date | null, b: Date | null) => (a && b ? (b.getTime() - a.getTime()) / 3_600_000 : 0);
    const totalHours = span(punchIn, punchOut) + span(punchIn2, punchOut2);
    const hoursWorked = totalHours > 0 ? totalHours : null;

    // Historical day (backlog / import): record it, but never apply a
    // retroactive late / red-day penalty.
    const backfilled = dayStart.getTime() < now - BACKFILL_AGE_MS;

    // No way-in scan counts as arriving after the grace time: late.
    const missingInLate = (await PolicyConfigService.get<boolean>("attendance.missing_punch_in.counts_as_late")) !== false;
    const lateStayGrace = await graceMinutesFor(employeeId, dayStart.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })).catch(() => 0);
    const isLate = backfilled ? false : (punchIn ? isPunchInLateForShift(punchIn, dayStart, shiftForDay, lateStayGrace) : missingInLate);
    const isShortHours = backfilled || hoursWorked === null || (await isHoursBased(employeeId))
        ? false
        : hoursWorked < shiftForDay.minDailyHours;
    const isRedDay = isLate || isShortHours;
    // The penalty depends on the rest of the month, so it is set by
    // recomputePenalties right after this day is saved.
    const penalty = "NONE" as const;
    // Overtime is paid only to the employees flagged for it, and only for hours
    // beyond that person's own daily threshold (e.g. 12h or 10h).
    // Overtime is only the time after working hours; a double shift keeps its own hours-based rule.
    const minimumMinutes = await safe(overtimeMinimumMinutes, 30, "overtime minimum");
    const allOvertime = !!emp?.overtimeEligible && (await fullOvertimeDays()).get(employeeId) === istWeekday(dayStart);
    const overtimeHours = allOvertime
        ? overtimeHoursForDay({ minimumMinutes, eligible: true, thresholdHours: 0.0001, hoursWorked })
        : isDouble
        ? overtimeHoursForDay({ minimumMinutes, eligible: true, thresholdHours: emp?.overtimeThresholdHours ?? 8, hoursWorked })
        : overtimeAfterHours({ minimumMinutes, eligible: !!emp?.overtimeEligible, thresholdHours: emp?.overtimeThresholdHours, ...shiftWindowOn(dayStart, shiftForDay), punchOut: punchOut2 ?? punchOut });

    // Flag the day for HR when it does not look like a clean in/out.
    const reasons: string[] = [];
    if (!punchIn) reasons.push("missing punch-in (counted as arriving after 9:45)");
    else if (!punchOut) reasons.push("missing punch-out");
    else if (punches.length === 1) reasons.push("single scan");
    if (all.length > 2 && !isDouble) reasons.push(`${all.length} scans in the day`);
    if (isDouble && pair2 && (!pair2.inAt || !pair2.outAt)) reasons.push("night shift has a missing scan");
    if (hoursWorked !== null && hoursWorked > (isDouble ? 25 : MAX_PLAUSIBLE_HOURS)) reasons.push(`implausible span (${hoursWorked.toFixed(1)}h)`);
    if (dayRes.unsure && !approved) reasons.push(`shift not confirmed: read as a ${dayRes.unsure} shift from the clock`);
    if (hadFuturePunch) reasons.push("future-dated punch ignored");
    if (dayRes.mixedUp) reasons.push("In/Out buttons pressed the not quite right way round: read by time.");
    // A shift still running has no Out yet: nothing to question until it is over.
    const stillOpen = !!punchIn && !punchOut && now - punchIn.getTime() < 16 * 3_600_000;
    const doubt = dayRes.doubt && !approved && !stillOpen ? dayRes.doubt : null;
    if (doubt) reasons.push(doubt);
    if (emp?.status === "EXITED" || (emp?.exitDate && deviceFirst.getTime() > emp.exitDate.getTime())) {
        reasons.push("punch after employee exit");
    }
    const needsReview = reasons.length > 0;
    const reviewReason = needsReview ? reasons.join("; ") : null;

    const common = {
        punchIn, punchOut, punchIn2, punchOut2, hoursWorked, isLate, isShortHours, isRedDay, penalty,
        source, backfilled, needsReview, reviewReason, deviceSyncedAt: new Date(),
        overtimeHours, shiftProfileId: shiftForDay.shiftProfileId,
    };
    const saved = await prisma.attendanceRecord.upsert({
        where: { employeeId_date: { employeeId, date: dayStart } },
        create: { employeeId, date: dayStart, ...common },
        update: common,
    });
    // They came in on a day of approved leave: it is an ordinary day, not leave.
    if (punchIn || punchOut) await safe(() => withdrawLeaveForWorkedDay(employeeId, istDateKey(dayStart)), false, "leave on a worked day");
    await recomputePenalties([employeeId], monthRangeOf(dayStart));

    // The department head is asked to look at a doubtful day, once, while it is still fresh.
    if (doubt && now - dayStart.getTime() < 3 * 86_400_000) await safe(() => askHeadToReview(employeeId, istDateKey(dayStart), doubt, saved.id), undefined, "head review notice");

    // Tell the person the first time today is marked late (the dedupe key stops repeats when the day is re-read).
    const isToday = dayStart.toLocaleDateString("en-CA") === new Date().toLocaleDateString("en-CA");
    if (isLate && punchIn && isToday) {
        await NotificationService.send({
            recipientEmployeeId: employeeId, type: "attendance_late", severity: "warning",
            title: "You are marked late today",
            body: `Your punch-in was at ${punchIn.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })}.`,
            relatedEntityType: "AttendanceRecord", relatedEntityId: saved.id,
            dedupeKey: `late:${dayStart.toLocaleDateString("en-CA")}`,
        }).catch((e) => console.warn("[attendance] could not send the late notification:", e?.message ?? e));
    }

    await prisma.biometricPunch.updateMany({
        where: { id: { in: punches.map((p) => p.id) } },
        data: { processedAt: new Date() },
    });

    attendanceChanged();
    // No audit row here (owner's decision, 2026-11-28): re-reading punches wrote over half a million identical entries.
    // The raw punches are the record; manual corrections, approvals and decisions are audited where they happen.
}

/**
 * Re-resolve every unmapped punch (an enrollment added after the fact) and
 * re-fold every employee-day that has biometric punches in the given range.
 * Used by the "attendance reconcile" HR action and after a new enrollment.
 */
export async function reconcile(params: { from?: Date; to?: Date; pendingOnly?: boolean; deviceUserId?: string } = {}): Promise<{ reResolved: number; foldedDays: number }> {
    // deviceUserId: only the punches of one device code (a person just added or linked), so it takes a moment, not minutes.
    const where: { punchAt?: { gte?: Date; lt?: Date }; deviceUserId?: string } = params.deviceUserId ? { deviceUserId: params.deviceUserId } : {};
    if (params.from || params.to) {
        where.punchAt = {};
        // Widen by a full day on each side so a punch that belongs to a
        // boundary attendance day (whatever shift window applies to it) is
        // still picked up, regardless of which clock hour that shift starts at.
        if (params.from) {
            const start = startOfDay(params.from);
            start.setDate(start.getDate() - 1);
            where.punchAt.gte = start;
        }
        if (params.to) {
            const end = startOfDay(params.to);
            end.setDate(end.getDate() + 2);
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

    // pendingOnly: just the days holding a punch that was never read into attendance (a fold that failed, or a punch
    // matched to its person only now). Reading everyone's days again changes nothing and took over a minute.
    const rows = await prisma.biometricPunch.findMany({
        where: { ...where, employeeId: { not: null }, ...(params.pendingOnly ? { processedAt: null } : {}) },
        select: { employeeId: true, punchAt: true },
    });
    const days = new Map<string, { employeeId: string; date: Date }>();
    for (const r of rows) {
        if (!r.employeeId) continue;
        const today = startOfDay(r.punchAt);
        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);
        days.set(`${r.employeeId}|${calendarDateKey(today)}`, { employeeId: r.employeeId, date: today });
        days.set(`${r.employeeId}|${calendarDateKey(yesterday)}`, { employeeId: r.employeeId, date: yesterday });
    }
    // Oldest day first: each red day's penalty depends on the red days before it
    // in the same month, so folding out of date order gives the wrong ladder.
    const ordered = [...days.values()].sort((a, b) => a.date.getTime() - b.date.getTime());
    let foldedDays = 0;
    const failedFold = new Set<string>();
    for (const { employeeId, date } of ordered) {
        try {
            await foldEmployeeDay(employeeId, date);
            foldedDays++;
        } catch (err) {
            failedFold.add(employeeId);
            console.error(`[biometric] reconcile fold failed for ${employeeId} ${calendarDateKey(date)}:`, err);
        }
    }
    // A punch the fold leaves unmarked (contractors, a punch outside the day's window) would be read again every 15
    // minutes for ever, which kept the one server busy for over a minute each time. Mark what was read; failures stay pending.
    if (params.pendingOnly && ordered.length) await prisma.biometricPunch.updateMany({ where: { ...where, employeeId: { not: null, notIn: [...failedFold] }, processedAt: null }, data: { processedAt: new Date() } });
    if (ordered.length) await recomputePenalties([...new Set(ordered.map((d) => d.employeeId))], { from: ordered[0].date, to: new Date(ordered[ordered.length - 1].date.getTime() + 86399999) });
    // Days corrected by hand are judged again too (they may hold no scan at all).
    if (params.deviceUserId) return { reResolved, foldedDays };
    const edited = await prisma.attendanceRecord.findMany({
        where: { source: { in: ["manual", "mixed"] }, punchIn: { not: null }, ...(params.from || params.to ? { date: { ...(params.from ? { gte: startOfDay(params.from) } : {}), ...(params.to ? { lte: startOfDay(params.to) } : {}) } } : { date: { gte: new Date(Date.now() - 60 * 86_400_000) } }) },
        select: { employeeId: true, date: true },
        orderBy: { date: "asc" },
    });
    for (const r of edited) {
        try { await reassessRecord(r.employeeId, r.date); } catch (err) { console.error(`[biometric] reassess failed for ${r.employeeId}:`, err); }
    }
    // Saved payslips follow the attendance they were built from.
    for (const d of ordered) markPayrollDirty([d.employeeId], d.date);

    return { reResolved, foldedDays };
}

export { recomputePenalties };
