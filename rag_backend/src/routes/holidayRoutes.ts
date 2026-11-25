import { requireArea } from "../utils/areaAccess";
import { Router } from "express";
import { listHolidays, createHoliday, deleteHoliday } from "../controllers/holidayController";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, requireHrDepartment } from "../middleware/rbac";

const router = Router();

// F10/F3.6: every employee reads the holiday calendar (their leave
// container's mini calendar - F3.6); only HR maintains it (F10).
router.get("/holidays", authMiddleware, requireAuth, listHolidays);
router.post("/holidays", authMiddleware, requireAuth, requireArea("company_settings"), createHoliday);
router.delete("/holidays/:id", authMiddleware, requireAuth, requireArea("company_settings"), deleteHoliday);

export default router;
