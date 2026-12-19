import { Response } from "express";
import { HrmsRequest } from "../middleware/rbac";
import prisma from "../prisma/client";
import { ingestPunches, reconcile, normalizeCode, ParsedPunch } from "../services/biometricAttendance.service";
import { forceRosterRepull } from "../services/biometricRosterGuard";
import { AuditService } from "../services/audit.service";
import { pollDevice, startZkTecoPollers } from "../services/zktecoPoller.service";
import { queueTerminalAdd } from "../services/deviceCommands.service";

/**
 * HR-facing biometric-attendance management: device registry, the enroll
 * number -> employee map, an idempotent batch ingest endpoint (for a LAN
 * bridge or a manual re-import), the unmapped-punch queue, and reconcile.
 * The device itself pushes to /iclock/* (iclock.routes.ts), not here.
 */

function parseTs(v: unknown): Date | null {
    if (typeof v !== "string" && typeof v !== "number") return null;
    const d = new Date(v);
    return isNaN(d.getTime()) ? null : d;
}

// ── Devices ─────────────────────────────────────────────────────────────
export const listDevices = async (_req: HrmsRequest, res: Response) => {
    const devices = await prisma.biometricDevice.findMany({ orderBy: { created_at: "asc" } });
    return res.json({ success: true, data: devices });
};

export const createDevice = async (req: HrmsRequest, res: Response) => {
    const { serialNumber, name, location, isActive, connectionMode, ipAddress, port, pollIntervalSec } = req.body ?? {};
    if (!serialNumber || !name) {
        return res.status(400).json({ success: false, message: "serialNumber and name are required." });
    }
    if (connectionMode === "PULL_TCP" && !ipAddress) {
        return res.status(400).json({ success: false, message: "ipAddress is required for a PULL_TCP device." });
    }
    const shared = {
        name, location: location ?? null, isActive: isActive ?? true,
        connectionMode: connectionMode ?? "PUSH",
        ipAddress: ipAddress ?? null,
        port: port ?? 4370,
        pollIntervalSec: pollIntervalSec ?? 60,
    };
    const device = await prisma.biometricDevice.upsert({
        where: { serialNumber: String(serialNumber).trim() },
        create: { serialNumber: String(serialNumber).trim(), ...shared, createdBy: req.employee?.EMPNO },
        update: shared,
    });
    await AuditService.logAction({ action: "Biometric device saved", moduleName: "HRMS.Attendance", recordId: device.id, newValue: device });
    if (device.connectionMode === "PULL_TCP") await startZkTecoPollers();
    return res.status(201).json({ success: true, data: device });
};

export const updateDevice = async (req: HrmsRequest, res: Response) => {
    const { id } = req.params;
    const { name, location, isActive, connectionMode, ipAddress, port, pollIntervalSec } = req.body ?? {};
    const device = await prisma.biometricDevice.update({
        where: { id: id as string },
        data: {
            ...(name !== undefined ? { name } : {}),
            ...(location !== undefined ? { location } : {}),
            ...(isActive !== undefined ? { isActive } : {}),
            ...(connectionMode !== undefined ? { connectionMode } : {}),
            ...(ipAddress !== undefined ? { ipAddress } : {}),
            ...(port !== undefined ? { port } : {}),
            ...(pollIntervalSec !== undefined ? { pollIntervalSec } : {}),
        },
    });
    await startZkTecoPollers(); // reschedule in case mode/interval/active changed
    return res.json({ success: true, data: device });
};

/** HR-triggered "test connection now" for a PULL_TCP device - runs one poll
 *  immediately and returns its result instead of waiting for the interval. */
export const testPollDevice = async (req: HrmsRequest, res: Response) => {
    const { id } = req.params;
    const result = await pollDevice(id as string);
    return res.status(result.ok ? 200 : 502).json({ success: result.ok, ...result });
};

// ── Enrollments (enroll number -> employee) ──────────────────────────────
export const listEnrollments = async (_req: HrmsRequest, res: Response) => {
    const rows = await prisma.biometricEnrollment.findMany({
        include: { employee: { select: { EMPNO: true, name: true, department: true } } },
        orderBy: { created_at: "asc" },
    });
    return res.json({ success: true, data: rows });
};

export const createEnrollment = async (req: HrmsRequest, res: Response) => {
    const { deviceUserId, employeeId, deviceSerial } = req.body ?? {};
    if (!deviceUserId || !employeeId) {
        return res.status(400).json({ success: false, message: "deviceUserId and employeeId are required." });
    }
    const emp = await prisma.employee.findUnique({ where: { EMPNO: String(employeeId) } });
    if (!emp) return res.status(404).json({ success: false, message: `No employee ${employeeId}.` });

    const row = await prisma.biometricEnrollment.upsert({
        where: { deviceSerial_deviceUserId: { deviceSerial: (deviceSerial ?? "").toString(), deviceUserId: String(deviceUserId) } },
        create: { deviceSerial: (deviceSerial ?? "").toString(), deviceUserId: String(deviceUserId), employeeId: String(employeeId), createdBy: req.employee?.EMPNO },
        update: { employeeId: String(employeeId), isActive: true },
    });
    await queueTerminalAdd(String(deviceUserId), emp.name, req.employee?.EMPNO ?? null);
    await AuditService.logAction({ action: "Biometric enrollment saved", moduleName: "HRMS.Attendance", recordId: row.id, targetEmpno: row.employeeId, newValue: row });

    // A new mapping usually means past punches for this PIN are now resolvable.
    const rec = await reconcile({ deviceUserId: String(deviceUserId) });
    return res.status(201).json({ success: true, data: row, reconcile: rec });
};

export const deleteEnrollment = async (req: HrmsRequest, res: Response) => {
    const { id } = req.params;
    await prisma.biometricEnrollment.update({ where: { id: id as string }, data: { isActive: false } });
    return res.json({ success: true });
};

// ── Batch ingest (LAN bridge / manual re-import) ─────────────────────────
export const ingestDeviceEvents = async (req: HrmsRequest, res: Response) => {
    const { deviceSerial, events } = req.body ?? {};
    if (!deviceSerial || !Array.isArray(events)) {
        return res.status(400).json({ success: false, message: "deviceSerial and events[] are required." });
    }
    const parsed: ParsedPunch[] = [];
    const skipped: string[] = [];
    for (const e of events) {
        const punchAt = parseTs(e?.punchAt);
        if (!e?.deviceUserId || !punchAt) {
            skipped.push(JSON.stringify(e));
            continue;
        }
        parsed.push({
            deviceUserId: String(e.deviceUserId),
            punchAt,
            deviceStatus: e.status != null ? String(e.status) : null,
            verifyMode: e.verifyMode != null ? String(e.verifyMode) : null,
            rawLine: JSON.stringify(e),
        });
    }
    const result = await ingestPunches({ deviceSerial: String(deviceSerial), events: parsed, skipped });
    return res.json({ success: true, data: result });
};

// ── Device user roster (captured from the ADMS USERINFO push) ────────────
// Each device user is classified so HR sees at a glance who is wired up:
//   matched          - resolves to an active employee (by EMPNO or override)
//   matched-inactive - EMPNO exists but the employee has EXITED
//   device-admin     - device privilege > 0 and no matching employee (ignore)
//   unmatched        - a real-looking code with no employee (typo / not onboarded)
export const listDeviceUsers = async (_req: HrmsRequest, res: Response) => {
    const users = await prisma.biometricDeviceUser.findMany({ orderBy: { deviceUserId: "asc" } });
    const enrollments = await prisma.biometricEnrollment.findMany({ where: { isActive: true } });
    const empByNo = new Map(
        (await prisma.employee.findMany({
            where: { deletedAt: null },
            select: { EMPNO: true, name: true, status: true },
        })).map((e) => [e.EMPNO, e]),
    );
    const data = users.map((u) => {
        const enr = enrollments.find(
            (e) => e.deviceUserId === u.deviceUserId && (e.deviceSerial === u.deviceSerial || e.deviceSerial === ""),
        );
        const emp = empByNo.get(enr?.employeeId ?? u.deviceUserId);
        const isDeviceAdmin = !!u.privilege && u.privilege !== "0";
        let status: "matched" | "matched-inactive" | "device-admin" | "unmatched";
        if (emp) status = emp.status === "EXITED" ? "matched-inactive" : "matched";
        else status = isDeviceAdmin ? "device-admin" : "unmatched";
        return {
            deviceSerial: u.deviceSerial,
            deviceUserId: u.deviceUserId,
            deviceName: u.name,
            privilege: u.privilege,
            isDeviceAdmin,
            cardNo: u.cardNo,
            lastSeenAt: u.lastSeenAt,
            status,
            mappedEmpno: emp?.EMPNO ?? null,
            employeeName: emp?.name ?? null,
            nameMismatch: !!emp && !!u.name && normLoose(emp.name) !== normLoose(u.name),
        };
    });
    return res.json({ success: true, data });
};

/** loose name compare: letters only, lowercased ("Jyoti Salve" ~ "jyotisalve"). */
function normLoose(s: string): string {
    return s.toLowerCase().replace(/[^a-z]/g, "");
}

// Active employees the device cannot record attendance for: no device-user
// row and no enrollment override. HR should enrol them on the device.
export const listUnenrolledEmployees = async (_req: HrmsRequest, res: Response) => {
    const [employees, deviceUsers, enrollments] = await Promise.all([
        prisma.employee.findMany({ where: { deletedAt: null, status: { not: "EXITED" } }, select: { EMPNO: true, name: true, department: true } }),
        prisma.biometricDeviceUser.findMany({ select: { deviceUserId: true } }),
        prisma.biometricEnrollment.findMany({ where: { isActive: true }, select: { employeeId: true } }),
    ]);
    const onDevice = new Set(deviceUsers.map((d) => d.deviceUserId));
    const mapped = new Set(enrollments.map((e) => e.employeeId));
    const data = employees.filter((e) => !onDevice.has(e.EMPNO) && !mapped.has(e.EMPNO));
    return res.json({ success: true, data });
};

// Force the device to re-send its full user roster on the next poll.
export const repullDeviceRoster = async (req: HrmsRequest, res: Response) => {
    const { id } = req.params;
    const device = await prisma.biometricDevice.findUnique({ where: { id: id as string } });
    if (!device) return res.status(404).json({ success: false, message: "We couldn't find device. It may have been moved or removed." });
    forceRosterRepull(device.serialNumber);
    await AuditService.logAction({ action: "Biometric roster re-pull requested", moduleName: "HRMS.Attendance", recordId: device.id });
    return res.json({ success: true, message: `Roster re-pull queued for ${device.serialNumber}; the device will dump its users on its next poll.` });
};

// Point a device code at a specific EMPNO via an enrollment override (used
// when the code was mistyped on the device, or reused for a new hire).
export const remapPunchCode = async (req: HrmsRequest, res: Response) => {
    const fromCode = normalizeCode(String(req.body?.fromCode ?? ""));
    const toEmpno = String(req.body?.toEmpno ?? "").trim();
    const deviceSerial = String(req.body?.deviceSerial ?? "").trim(); // "" = all devices
    if (!fromCode || !toEmpno) {
        return res.status(400).json({ success: false, message: "fromCode and toEmpno are required." });
    }
    const emp = await prisma.employee.findFirst({ where: { EMPNO: toEmpno, deletedAt: null }, select: { EMPNO: true } });
    if (!emp) return res.status(400).json({ success: false, message: `No employee '${toEmpno}'.` });

    const row = await prisma.biometricEnrollment.upsert({
        where: { deviceSerial_deviceUserId: { deviceSerial, deviceUserId: fromCode } },
        create: { deviceSerial, deviceUserId: fromCode, employeeId: toEmpno, createdBy: req.employee?.EMPNO },
        update: { employeeId: toEmpno, isActive: true },
    });
    const rec = await reconcile({});
    await AuditService.logAction({ action: "Biometric code remapped", moduleName: "HRMS.Attendance", recordId: row.id, targetEmpno: toEmpno, entityType: "BiometricEnrollment", entityId: row.id, newValue: { fromCode, toEmpno, deviceSerial, ...rec } });
    return res.json({ success: true, data: row, reconcile: rec });
};

// ── Reconciliation ──────────────────────────────────────────────────────
export const listUnmappedPunches = async (req: HrmsRequest, res: Response) => {
    // Every scan with no employee, grouped per device code over the whole history (not just the latest rows), with the
    // name the device holds for that code and, for the day asked, the first and last scan.
    const day = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date ?? "")) ? String(req.query.date) : new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
    const dayStart = new Date(new Date(`${day}T00:00:00Z`).getTime() - 5.5 * 3_600_000);
    const dayEnd = new Date(dayStart.getTime() + 86_400_000);
    const groups = await prisma.biometricPunch.groupBy({
        by: ["deviceSerial", "deviceUserId"],
        where: { employeeId: null, NOT: { deviceSerial: { startsWith: "TEST" } } },
        _count: { _all: true }, _min: { punchAt: true }, _max: { punchAt: true },
    });
    const onDay = await prisma.biometricPunch.groupBy({
        by: ["deviceSerial", "deviceUserId"],
        where: { employeeId: null, punchAt: { gte: dayStart, lt: dayEnd } },
        _count: { _all: true }, _min: { punchAt: true }, _max: { punchAt: true },
    });
    const dayMap = new Map(onDay.map((g) => [`${g.deviceSerial}|${g.deviceUserId}`, g]));
    const names = await prisma.biometricDeviceUser.findMany({ select: { deviceSerial: true, deviceUserId: true, name: true } });
    const nameMap = new Map(names.map((n) => [`${n.deviceSerial}|${n.deviceUserId}`, n.name]));
    const nameByCode = new Map(names.filter((n) => n.name).map((n) => [n.deviceUserId, n.name]));
    const data = groups.map((g) => {
        const k = `${g.deviceSerial}|${g.deviceUserId}`;
        const d = dayMap.get(k);
        const numeric = /^\d+$/.test(g.deviceUserId);
        return {
            deviceSerial: g.deviceSerial,
            deviceUserId: g.deviceUserId,
            count: g._count._all,
            firstAt: g._min.punchAt,
            lastAt: g._max.punchAt,
            deviceName: nameMap.get(k) ?? nameByCode.get(g.deviceUserId) ?? null,
            suggestedEmpno: numeric ? `EMP${g.deviceUserId.padStart(3, "0")}` : g.deviceUserId,
            countOnDay: d?._count._all ?? 0,
            firstOnDay: d?._min.punchAt ?? null,
            lastOnDay: d?._max.punchAt ?? null,
        };
    }).sort((a, b) => (b.countOnDay > 0 ? 1 : 0) - (a.countOnDay > 0 ? 1 : 0) || (b.lastAt?.getTime() ?? 0) - (a.lastAt?.getTime() ?? 0));
    return res.json({ success: true, data, date: day });
};

/** GET /attendance/biometric/unmapped/history - the days someone with no profile yet punched, newest first (last 120 days). */
export const unmappedHistory = async (req: HrmsRequest, res: Response) => {
    const deviceSerial = String(req.query.deviceSerial ?? "");
    const deviceUserId = String(req.query.deviceUserId ?? "");
    if (!deviceSerial || !deviceUserId) return res.status(400).json({ success: false, message: "Choose a person first." });
    const rows = await prisma.$queryRaw<{ day: string; first: Date; last: Date; n: number }[]>`
        select to_char((punch_at + interval '5 hours 30 minutes')::date, 'YYYY-MM-DD') as day, min(punch_at) as first, max(punch_at) as last, count(*)::int as n
        from hr_biometric_punches
        where employee_id is null and device_serial = ${deviceSerial} and device_user_id = ${deviceUserId}
          and punch_at > now() - interval '120 days'
        group by 1 order by 1 desc`;
    return res.json({ success: true, data: rows });
};

export const reconcileNow = async (req: HrmsRequest, res: Response) => {
    const from = parseTs(req.body?.from) ?? undefined;
    const to = parseTs(req.body?.to) ?? undefined;
    const result = await reconcile({ from, to });
    await AuditService.logAction({ action: "Biometric attendance reconciled", moduleName: "HRMS.Attendance", newValue: { from, to, ...result } });
    return res.json({ success: true, data: result });
};
