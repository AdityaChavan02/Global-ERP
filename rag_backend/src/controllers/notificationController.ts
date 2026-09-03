import { Response } from "express";
import { Role } from "@prisma/client";
import { HrmsRequest } from "../middleware/rbac";
import { NotificationService, NOTIFICATION_CATEGORIES, NotificationCategory, categoryForType } from "../services/notification.service";
import { decideLeaveApplication } from "../services/leaveApplication.service";
import { decideCompOffWorkRequest } from "../services/compOffWork.service";
import { AlreadyDecidedError } from "../services/approvalWorkflow.service";
import prisma from "../prisma/client";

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

/** Map the requesting user's role to the string the approval engine expects.
 * HR-department HR logins act as HR; the Admin department acts as ADMIN;
 * everyone else acts as EMPLOYEE (the MANAGER stage is then authorised by
 * the applicant's live reportingManagerId, not by this string). */
function approverRole(req: HrmsRequest): "EMPLOYEE" | "HR" | "ADMIN" {
    if (req.user?.role === Role.HR && req.user.department_id === "dept-hr") return "HR";
    if (req.user?.role === Role.ADMIN || req.user?.department_id === "dept-admin") return "ADMIN";
    return "EMPLOYEE";
}

/** Inline approve / reject straight from the notification panel. Only the
 * approval types whose decision path is a single call are supported; anything
 * multi-step still routes the user to the owning screen. */
export const quickDecideNotification = async (req: HrmsRequest, res: Response) => {
    const empno = requireOwnEmployee(req, res);
    if (!empno) return;

    const n = await prisma.notification.findFirst({ where: { id: req.params.id as string, recipientEmployeeId: empno } });
    if (!n) return res.status(404).json({ success: false, message: "Notification not found." });
    if (categoryForType(n.type) !== "approvals") {
        return res.status(400).json({ success: false, message: "This notification is not an approval." });
    }
    if (n.actionTakenAt) return res.status(409).json({ success: false, message: "This request has already been decided." });

    const decision = req.body?.decision;
    if (decision !== "APPROVED" && decision !== "REJECTED") {
        return res.status(400).json({ success: false, message: "decision must be APPROVED or REJECTED." });
    }
    if (!n.relatedEntityId) {
        return res.status(400).json({ success: false, message: "This notification has no linked request." });
    }

    const role = approverRole(req);
    try {
        if (n.type === "leave_approval_pending") {
            await decideLeaveApplication({ leaveApplicationId: n.relatedEntityId, decidingEmpno: empno, decidingRole: role, decision });
        } else if (n.type === "comp_off_work_pending") {
            await decideCompOffWorkRequest({ creditId: n.relatedEntityId, decidingEmpno: empno, decidingRole: role, decision });
        } else {
            return res.status(422).json({ success: false, message: "Open this request in its own screen to decide it." });
        }
    } catch (error) {
        const message = error instanceof Error ? error.message : "Could not record the decision.";
        const status = error instanceof AlreadyDecidedError ? 409 : 400;
        return res.status(status).json({ success: false, message });
    }

    await NotificationService.markActionTaken(n.id, empno);
    return res.status(200).json({ success: true });
};
