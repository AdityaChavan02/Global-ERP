import { Response } from "express";
import { Role } from "@prisma/client";
import { HrmsRequest } from "../middleware/rbac";
import { NotificationService, NOTIFICATION_CATEGORIES, NotificationCategory, categoryForType } from "../services/notification.service";
import { getQuickDecider } from "../services/notificationActions";
import { AlreadyDecidedError } from "../services/approvalWorkflow.service";
import prisma from "../prisma/client";

/**
 * A notification inbox is inherently self-scoped - even HR/Admin only see
 * their own notifications here, never someone else's, so every handler
 * below keys strictly off req.employee.EMPNO rather than any request param.
 */

function requireOwnEmployee(req: HrmsRequest, res: Response): string | null {
    // Director logins have no employee record but do receive notifications under their login number.
    const isDirector = req.user?.role === Role.MANAGEMENT || req.user?.role === ("DIRECTOR" as Role);
    const empno = req.employee?.EMPNO ?? (isDirector ? req.user?.employee_id : undefined);
    if (!empno) {
        // A login with no employee record (HR or admin system account) has nothing to show.
        if (req.method === "GET") {
            res.status(200).json({ success: true, data: [], count: 0, byCategory: {} });
            return null;
        }
        res.status(400).json({ success: false, message: "No employee record is linked to this account." });
        return null;
    }
    return empno;
}

function parseCategory(v: unknown): NotificationCategory | undefined {
    return NOTIFICATION_CATEGORIES.includes(v as NotificationCategory) ? (v as NotificationCategory) : undefined;
}

export const listMyNotifications = async (req: HrmsRequest, res: Response) => {
    const empno = requireOwnEmployee(req, res);
    if (!empno) return;
    const unreadOnly = req.query.unreadOnly === "true";
    const category = parseCategory(req.query.category);
    const limit = req.query.limit ? Math.min(Number(req.query.limit), 300) : undefined;
    const notifications = await NotificationService.listForEmployee(empno, { unreadOnly, category, limit });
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
    if (!ok) return res.status(404).json({ success: false, message: "We couldn't find notification. It may have been moved or removed." });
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
    if (!ok) return res.status(404).json({ success: false, message: "We couldn't find notification. It may have been moved or removed." });
    res.status(200).json({ success: true });
};

export const deleteNotification = async (req: HrmsRequest, res: Response) => {
    const empno = requireOwnEmployee(req, res);
    if (!empno) return;
    const ok = await NotificationService.softDelete(req.params.id as string, empno);
    if (!ok) return res.status(404).json({ success: false, message: "We couldn't find notification. It may have been moved or removed." });
    res.status(200).json({ success: true });
};

/** Map the requesting user to the role string the approval engine expects.
 * Only an HR-department HR login may act on an HR stage; everyone else is
 * evaluated as a manager (the MANAGER stage is authorised by the applicant's
 * live reportingManagerId, not by this string). Mirrors
 * decideLeaveApplicationController - the engine has no ADMIN branch, so there
 * is no third value to return. */
function approverRole(req: HrmsRequest): "EMPLOYEE" | "HR" {
    return req.user?.role === Role.HR && req.user.department_id === "dept-hr" ? "HR" : "EMPLOYEE";
}

/** Inline approve / reject straight from the notification panel. Dispatches to
 * the decider the owning feature module registered for this notification type
 * (see notificationActions.ts); anything without one routes the user to the
 * owning screen. */
export const quickDecideNotification = async (req: HrmsRequest, res: Response) => {
    const empno = requireOwnEmployee(req, res);
    if (!empno) return;

    const n = await prisma.notification.findFirst({ where: { id: req.params.id as string, recipientEmployeeId: empno } });
    if (!n) return res.status(404).json({ success: false, message: "We couldn't find notification. It may have been moved or removed." });
    if (categoryForType(n.type) !== "approvals") {
        return res.status(400).json({ success: false, message: "This notification is not an approval." });
    }
    if (n.actionTakenAt) return res.status(409).json({ success: false, message: "This request has already been decided." });

    const decision = req.body?.decision;
    if (decision !== "APPROVED" && decision !== "REJECTED") {
        return res.status(400).json({ success: false, message: "decision must be APPROVED or REJECTED." });
    }
    const remark = String(req.body?.remark ?? "").trim().slice(0, 500);
    if (remark.length < 3) return res.status(400).json({ success: false, message: "Write a remark for your decision." });
    if (!n.relatedEntityId) {
        return res.status(400).json({ success: false, message: "This notification has no linked request." });
    }

    const decide = getQuickDecider(n.type);
    if (!decide) {
        return res.status(422).json({ success: false, message: "Open this request in its own screen to decide it." });
    }

    try {
        await decide(n.relatedEntityId, { empno, role: approverRole(req), decision, remark });
        await prisma.notification.update({ where: { id: n.id }, data: { body: `${n.body}\nRemark: ${remark}` } }).catch(() => undefined);
    } catch (error) {
        const message = error instanceof Error ? error.message : "Could not record the decision.";
        const status = error instanceof AlreadyDecidedError ? 409 : 400;
        return res.status(status).json({ success: false, message });
    }

    // The decision is committed; clearing the notification is bookkeeping. A
    // failure here must not turn a successful approval into an error response -
    // log it (the row stays actionable, a re-click hits the 409 fast-path).
    await NotificationService.markActionTaken(n.id, empno).catch((e) =>
        console.error("[quickDecideNotification] markActionTaken failed", n.id, e),
    );
    return res.status(200).json({ success: true });
};
