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

const router = Router();

const globalMiddlewares = [authMiddleware, requireAuth, loadEmployeeContext];

router.get("/notifications", ...globalMiddlewares, listMyNotifications);
router.get("/notifications/unread-count", ...globalMiddlewares, getMyUnreadCount);
router.post("/notifications/read-all", ...globalMiddlewares, markAllNotificationsRead);
router.patch("/notifications/:id/read", ...globalMiddlewares, markNotificationRead);
router.patch("/notifications/:id/action-taken", ...globalMiddlewares, markNotificationActionTaken);
router.patch("/notifications/:id/quick-decide", ...globalMiddlewares, quickDecideNotification);
router.delete("/notifications/:id", ...globalMiddlewares, deleteNotification);

export default router;
