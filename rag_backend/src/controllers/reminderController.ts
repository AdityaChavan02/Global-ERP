import { Response } from "express";
import prisma from "../prisma/client";
import { HrmsRequest } from "../middleware/rbac";
import { AuthRequest } from "../middleware/authMiddleware";
import { ReminderService } from "../services/reminder.service";

// Reminders are strictly owner-scoped. Every handler keys off the caller's
// own EMPNO; the RLS-bound req.db enforces the same at the row level.

const db = (req: HrmsRequest) => ((req as AuthRequest).db as typeof prisma | undefined) ?? prisma;

function ownEmpno(req: HrmsRequest, res: Response): string | null {
    if (!req.employee?.EMPNO) {
        // A login with no employee record (HR or admin system account) simply has nothing to show.
        if (req.method === "GET") {
            res.status(200).json({ success: true, data: [], count: 0, byCategory: {} });
            return null;
        }
        res.status(400).json({ success: false, message: "No employee record is linked to this account." });
        return null;
    }
    return req.employee.EMPNO;
}

export const listReminders = async (req: HrmsRequest, res: Response) => {
    const empno = ownEmpno(req, res);
    if (!empno) return;
    const { entityType, entityId, status } = req.query as Record<string, string>;
    const data = await ReminderService.list(db(req), empno, { entityType, entityId, status });
    res.json({ success: true, data });
};

export const getImminentReminders = async (req: HrmsRequest, res: Response) => {
    const empno = ownEmpno(req, res);
    if (!empno) return;
    const data = await ReminderService.imminent(db(req), empno);
    res.json({ success: true, data });
};

export const createReminder = async (req: HrmsRequest, res: Response) => {
    const empno = ownEmpno(req, res);
    if (!empno) return;
    try {
        const data = await ReminderService.create(db(req), empno, req.body ?? {});
        res.status(201).json({ success: true, data });
    } catch (e: any) {
        res.status(400).json({ success: false, message: e.message || "We couldn't create the reminder just now. Please try again." });
    }
};

export const updateReminder = async (req: HrmsRequest, res: Response) => {
    const empno = ownEmpno(req, res);
    if (!empno) return;
    const data = await ReminderService.update(db(req), empno, req.params.id as string, req.body ?? {});
    if (!data) return res.status(404).json({ success: false, message: "We couldn't find reminder. It may have been moved or removed." });
    res.json({ success: true, data });
};

export const deleteReminder = async (req: HrmsRequest, res: Response) => {
    const empno = ownEmpno(req, res);
    if (!empno) return;
    const ok = await ReminderService.remove(db(req), empno, req.params.id as string);
    if (!ok) return res.status(404).json({ success: false, message: "We couldn't find reminder. It may have been moved or removed." });
    res.json({ success: true });
};

export const snoozeReminder = async (req: HrmsRequest, res: Response) => {
    const empno = ownEmpno(req, res);
    if (!empno) return;
    const minutes = Math.max(1, Math.min(60 * 24 * 30, parseInt(req.body?.minutes, 10) || 10));
    const data = await ReminderService.snooze(db(req), empno, req.params.id as string, minutes);
    if (!data) return res.status(404).json({ success: false, message: "We couldn't find reminder. It may have been moved or removed." });
    res.json({ success: true, data });
};
