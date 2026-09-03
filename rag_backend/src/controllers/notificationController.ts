import { Response } from "express";
import { HrmsRequest } from "../middleware/rbac";
import { NotificationService } from "../services/notification.service";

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

export const listMyNotifications = async (req: HrmsRequest, res: Response) => {
    const empno = requireOwnEmployee(req, res);
    if (!empno) return;
    const unreadOnly = req.query.unreadOnly === "true";
    const notifications = await NotificationService.listForEmployee(empno, { unreadOnly });
    res.status(200).json({ success: true, data: notifications });
};

export const getMyUnreadCount = async (req: HrmsRequest, res: Response) => {
    const empno = requireOwnEmployee(req, res);
    if (!empno) return;
    const count = await NotificationService.unreadCount(empno);
    res.status(200).json({ success: true, count });
};

export const markNotificationRead = async (req: HrmsRequest, res: Response) => {
    const empno = requireOwnEmployee(req, res);
    if (!empno) return;
    const ok = await NotificationService.markRead(req.params.id as string, empno);
    if (!ok) return res.status(404).json({ success: false, message: "Notification not found." });
    res.status(200).json({ success: true });
};

export const markNotificationActionTaken = async (req: HrmsRequest, res: Response) => {
    const empno = requireOwnEmployee(req, res);
    if (!empno) return;
    const ok = await NotificationService.markActionTaken(req.params.id as string, empno);
    if (!ok) return res.status(404).json({ success: false, message: "Notification not found." });
    res.status(200).json({ success: true });
};
