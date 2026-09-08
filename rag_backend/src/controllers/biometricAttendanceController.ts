import { Response } from "express";
import { HrmsRequest } from "../middleware/rbac";
import prisma from "../prisma/client";
import { ingestPunches, reconcile, ParsedPunch } from "../services/biometricAttendance.service";
import { AuditService } from "../services/audit.service";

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
    const { serialNumber, name, location, isActive } = req.body ?? {};
    if (!serialNumber || !name) {
        return res.status(400).json({ success: false, message: "serialNumber and name are required." });
    }
    const device = await prisma.biometricDevice.upsert({
        where: { serialNumber: String(serialNumber).trim() },
        create: { serialNumber: String(serialNumber).trim(), name, location: location ?? null, isActive: isActive ?? true, createdBy: req.employee?.EMPNO },
        update: { name, location: location ?? null, isActive: isActive ?? true },
    });
    await AuditService.logAction({ action: "Biometric device saved", moduleName: "HRMS.Attendance", recordId: device.id, newValue: device });
    return res.status(201).json({ success: true, data: device });
};

export const updateDevice = async (req: HrmsRequest, res: Response) => {
    const { id } = req.params;
    const { name, location, isActive } = req.body ?? {};
    const device = await prisma.biometricDevice.update({
        where: { id: id as string },
        data: {
            ...(name !== undefined ? { name } : {}),
            ...(location !== undefined ? { location } : {}),
            ...(isActive !== undefined ? { isActive } : {}),
        },
    });
    return res.json({ success: true, data: device });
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
    await AuditService.logAction({ action: "Biometric enrollment saved", moduleName: "HRMS.Attendance", recordId: row.id, targetEmpno: row.employeeId, newValue: row });

    // A new mapping usually means past punches for this PIN are now resolvable.
    const rec = await reconcile({});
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
export const listDeviceUsers = async (_req: HrmsRequest, res: Response) => {
    const users = await prisma.biometricDeviceUser.findMany({ orderBy: { deviceUserId: "asc" } });
    const enrollments = await prisma.biometricEnrollment.findMany({ where: { isActive: true } });
    const empByNo = new Map(
        (await prisma.employee.findMany({ where: { deletedAt: null }, select: { EMPNO: true, name: true } })).map((e) => [e.EMPNO, e.name]),
    );
    const data = users.map((u) => {
        const enr = enrollments.find(
            (e) => e.deviceUserId === u.deviceUserId && (e.deviceSerial === u.deviceSerial || e.deviceSerial === ""),
        );
        const mappedEmpno = enr?.employeeId ?? (empByNo.has(u.deviceUserId) ? u.deviceUserId : null);
        return {
            deviceSerial: u.deviceSerial,
            deviceUserId: u.deviceUserId,
            deviceName: u.name,
            privilege: u.privilege,
            isAdmin: !!u.privilege && u.privilege !== "0",
            cardNo: u.cardNo,
            lastSeenAt: u.lastSeenAt,
            mappedEmpno,
            mappedEmployeeName: mappedEmpno ? empByNo.get(mappedEmpno) ?? null : null,
            matchesEmployeeByCode: empByNo.has(u.deviceUserId),
        };
    });
    return res.json({ success: true, data });
};

// ── Reconciliation ──────────────────────────────────────────────────────
export const listUnmappedPunches = async (_req: HrmsRequest, res: Response) => {
    const rows = await prisma.biometricPunch.findMany({
        where: { employeeId: null },
        orderBy: { punchAt: "desc" },
        take: 500,
    });
    // Group by (deviceSerial, deviceUserId) so HR sees "PIN 42 has 17 unmapped punches".
    const byPin = new Map<string, { deviceSerial: string; deviceUserId: string; count: number; firstAt: Date; lastAt: Date }>();
    for (const r of rows) {
        const k = `${r.deviceSerial}|${r.deviceUserId}`;
        const g = byPin.get(k);
        if (g) {
            g.count++;
            if (r.punchAt < g.firstAt) g.firstAt = r.punchAt;
            if (r.punchAt > g.lastAt) g.lastAt = r.punchAt;
        } else {
            byPin.set(k, { deviceSerial: r.deviceSerial, deviceUserId: r.deviceUserId, count: 1, firstAt: r.punchAt, lastAt: r.punchAt });
        }
    }
    return res.json({ success: true, data: [...byPin.values()] });
};

export const reconcileNow = async (req: HrmsRequest, res: Response) => {
    const from = parseTs(req.body?.from) ?? undefined;
    const to = parseTs(req.body?.to) ?? undefined;
    const result = await reconcile({ from, to });
    await AuditService.logAction({ action: "Biometric attendance reconciled", moduleName: "HRMS.Attendance", newValue: { from, to, ...result } });
    return res.json({ success: true, data: result });
};
