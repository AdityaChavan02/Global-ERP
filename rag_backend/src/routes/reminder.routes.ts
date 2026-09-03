import { Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, loadEmployeeContext } from "../middleware/rbac";
import { attachRlsDb } from "../middleware/rlsContext";
import {
    listReminders,
    getImminentReminders,
    createReminder,
    updateReminder,
    deleteReminder,
    snoozeReminder,
} from "../controllers/reminderController";

const router = Router();
const mw = [authMiddleware, requireAuth, loadEmployeeContext, attachRlsDb];

router.get("/reminders", ...mw, listReminders);
router.get("/reminders/imminent", ...mw, getImminentReminders);
router.post("/reminders", ...mw, createReminder);
router.patch("/reminders/:id", ...mw, updateReminder);
router.post("/reminders/:id/snooze", ...mw, snoozeReminder);
router.delete("/reminders/:id", ...mw, deleteReminder);

export default router;
