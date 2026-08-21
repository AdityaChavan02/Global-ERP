import { Router } from "express";
import {
    punchInController,
    punchOutController,
    listMyAttendance,
    getMyAttendanceSummary,
    listAttendanceForEmployee,
    getAttendanceSummaryForEmployee,
} from "../controllers/attendanceController";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, loadEmployeeContext, requireEmployeeOwnership } from "../middleware/rbac";

const router = Router();

router.use(authMiddleware, requireAuth, loadEmployeeContext);

// Employee self-service (spec 6.4): punch in/out and view my own records.
router.post("/attendance/punch-in", punchInController);
router.post("/attendance/punch-out", punchOutController);
router.get("/attendance/my-records", listMyAttendance);
router.get("/attendance/my-summary", getMyAttendanceSummary);

// Manager/HR view of a direct report or, for HR/Admin, any employee.
router.get("/employee/:empNo/attendance", requireEmployeeOwnership("empNo", { allowManagerOfTarget: true }), listAttendanceForEmployee);
router.get("/employee/:empNo/attendance-summary", requireEmployeeOwnership("empNo", { allowManagerOfTarget: true }), getAttendanceSummaryForEmployee);

export default router;
