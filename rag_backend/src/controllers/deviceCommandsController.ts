import { Response } from "express";
import { HrmsRequest } from "../middleware/rbac";
import { createCommand, listCommands, retryCommand, DeviceCommandError } from "../services/deviceCommands.service";

const serialOf = (v: unknown) => String(v ?? "").trim().slice(0, 64);

export const listDeviceCommands = async (req: HrmsRequest, res: Response) => {
    const rows = await listCommands(serialOf(req.query.serial) || undefined);
    return res.json({ success: true, data: rows.map((r) => ({ id: r.id, deviceSerial: r.device_serial, kind: r.kind, code: r.user_code, name: r.name, value: r.value, attempts: r.attempts, retryAt: r.retry_at, status: r.status, error: r.error, requestedBy: r.requested_by, requestedAt: r.requested_at, finishedAt: r.finished_at })) });
};

export const createDeviceCommand = async (req: HrmsRequest, res: Response) => {
    try {
        const b = (req.body ?? {}) as { serial?: unknown; kind?: unknown; code?: unknown; name?: unknown; value?: unknown; confirm?: unknown };
        const row = await createCommand({ serial: serialOf(b.serial), kind: b.kind, code: b.code, name: b.name, value: b.value, confirm: b.confirm, empno: req.employee?.EMPNO ?? null, userId: (req as { user?: { id?: number } }).user?.id });
        return res.status(201).json({ success: true, data: { id: row.id, status: row.status } });
    } catch (e) {
        if (e instanceof DeviceCommandError) return res.status(400).json({ success: false, message: e.message });
        console.error("Device command error:", e);
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
};

export const retryDeviceCommand = async (req: HrmsRequest, res: Response) => {
    try {
        const row = await retryCommand(req.params.id, { empno: req.employee?.EMPNO ?? null, userId: (req as { user?: { id?: number } }).user?.id });
        return res.status(201).json({ success: true, data: { id: row.id, status: row.status } });
    } catch (e) {
        if (e instanceof DeviceCommandError) return res.status(400).json({ success: false, message: e.message });
        console.error("Device command retry error:", e);
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
};
