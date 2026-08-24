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

router.use("/notifications", authMiddleware, requireAuth, loadEmployeeContext);

router.get("/notifications", listMyNotifications);
router.get("/notifications/unread-count", getMyUnreadCount);
router.patch("/notifications/:id/read", markNotificationRead);
router.patch("/notifications/:id/action-taken", markNotificationActionTaken);

export default router;
