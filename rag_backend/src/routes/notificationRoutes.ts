import { Router } from "express";
import {
    listMyNotifications,
    getMyUnreadCount,
    markNotificationRead,
    markNotificationActionTaken,
} from "../controllers/notificationController";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, loadEmployeeContext } from "../middleware/rbac";

const router = Router();

const globalMiddlewares = [authMiddleware, requireAuth, loadEmployeeContext];

router.get("/notifications", ...globalMiddlewares, listMyNotifications);
router.get("/notifications/unread-count", ...globalMiddlewares, getMyUnreadCount);
router.patch("/notifications/:id/read", ...globalMiddlewares, markNotificationRead);
router.patch("/notifications/:id/action-taken", ...globalMiddlewares, markNotificationActionTaken);

export default router;
