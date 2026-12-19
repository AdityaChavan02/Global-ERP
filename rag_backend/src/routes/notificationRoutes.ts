import { Router } from "express";
import {
    listMyNotifications,
    getMyUnreadCount,
    markNotificationRead,
    markAllNotificationsRead,
    markNotificationActionTaken,
    deleteNotification,
    quickDecideNotification,
} from "../controllers/notificationController";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, loadEmployeeContext } from "../middleware/rbac";
import { isPushEndpoint, publicKey, subscribe, unsubscribe } from "../services/push.service";

const router = Router();

const globalMiddlewares = [authMiddleware, requireAuth, loadEmployeeContext];

// Phone and browser notifications: each person registers only their own device.
router.get("/push/key", authMiddleware, requireAuth, (_req, res) => res.json({ success: true, key: publicKey() }));
router.post("/push/subscribe", authMiddleware, requireAuth, async (req: any, res) => {
    const empno = req.user?.employee_id;
    if (!empno || !isPushEndpoint(req.body?.endpoint)) return res.status(400).json({ success: false, message: "This device can't yet receive notifications." });
    await subscribe(empno, req.body.endpoint);
    return res.json({ success: true });
});
router.post("/push/unsubscribe", authMiddleware, requireAuth, async (req: any, res) => {
    if (req.user?.employee_id && typeof req.body?.endpoint === "string") await unsubscribe(req.user.employee_id, req.body.endpoint);
    return res.json({ success: true });
});

router.get("/notifications", ...globalMiddlewares, listMyNotifications);
router.get("/notifications/unread-count", ...globalMiddlewares, getMyUnreadCount);
router.post("/notifications/read-all", ...globalMiddlewares, markAllNotificationsRead);
router.patch("/notifications/:id/read", ...globalMiddlewares, markNotificationRead);
router.patch("/notifications/:id/action-taken", ...globalMiddlewares, markNotificationActionTaken);
router.patch("/notifications/:id/quick-decide", ...globalMiddlewares, quickDecideNotification);
router.delete("/notifications/:id", ...globalMiddlewares, deleteNotification);

export default router;
