import { Response } from "express";
import { HrmsRequest } from "../middleware/rbac";
import { NotificationService, NOTIFICATION_CATEGORIES, NotificationCategory } from "../services/notification.service";

/**
 * A notification inbox is inherently self-scoped - even HR/Admin only see
 * their own notifications here, never someone else's, so every handler
 * below keys strictly off req.employee.EMPNO rather than any request param.
 */

function requireOwnEmployee(req: HrmsRequest, res: Response): string | null {
    if (!req.employee?.EMPNO) {
        res.status(400).json({ success: false, message: "No employee record is linked to this account." });
        return null;
    }
    return req.employee.EMPNO;
}

function parseCategory(v: unknown): NotificationCategory | undefined {
    return NOTIFICATION_CATEGORIES.includes(v as NotificationCategory) ? (v as NotificationCategory) : undefined;
}

export const listMyNotifications = async (req: HrmsRequest, res: Response) => {
    const empno = requireOwnEmployee(req, res);
    if (!empno) return;
    const unreadOnly = req.query.unreadOnly === "true";
    const category = parseCategory(req.query.category);
    const notifications = await NotificationService.listForEmployee(empno, { unreadOnly, category });
    res.status(200).json({ success: true, data: notifications });
};

export const getMyUnreadCount = async (req: HrmsRequest, res: Response) => {
    const empno = requireOwnEmployee(req, res);
    if (!empno) return;
    const breakdown = await NotificationService.unreadBreakdown(empno);
    res.status(200).json({ success: true, count: breakdown.total, byCategory: breakdown.byCategory });
};

export const markNotificationRead = async (req: HrmsRequest, res: Response) => {
    const empno = requireOwnEmployee(req, res);
    if (!empno) return;
    const read = req.body?.read !== false;
    const ok = await NotificationService.markRead(req.params.id as string, empno, read);
    if (!ok) return res.status(404).json({ success: false, message: "Notification not found." });
    res.status(200).json({ success: true });
};

export const markAllNotificationsRead = async (req: HrmsRequest, res: Response) => {
    const empno = requireOwnEmployee(req, res);
    if (!empno) return;
    const category = parseCategory(req.body?.category);
    const count = await NotificationService.markAllRead(empno, category);
    res.status(200).json({ success: true, count });
};

export const markNotificationActionTaken = async (req: HrmsRequest, res: Response) => {
    const empno = requireOwnEmployee(req, res);
    if (!empno) return;
    const ok = await NotificationService.markActionTaken(req.params.id as string, empno);
    if (!ok) return res.status(404).json({ success: false, message: "Notification not found." });
    res.status(200).json({ success: true });
};

export const deleteNotification = async (req: HrmsRequest, res: Response) => {
    const empno = requireOwnEmployee(req, res);
    if (!empno) return;
    const ok = await NotificationService.softDelete(req.params.id as string, empno);
    if (!ok) return res.status(404).json({ success: false, message: "Notification not found." });
    res.status(200).json({ success: true });
};
