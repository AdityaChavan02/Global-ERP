import { Router } from "express";
import { Role } from "@prisma/client";
import {
    punchInController,
    punchOutController,
    listMyAttendance,
    getMyAttendanceSummary,
    listAttendanceForEmployee,
    getAttendanceSummaryForEmployee,
    getOrgAttendanceOverviewController,
    getOrgDashboardStatsController,
} from "../controllers/attendanceController";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, requireRole, loadEmployeeContext, requireEmployeeOwnership } from "../middleware/rbac";

const router = Router();

router.use(["/attendance", "/employee"], authMiddleware, requireAuth, loadEmployeeContext);

// Employee self-service (spec 6.4): punch in/out and view my own records.
router.post("/attendance/punch-in", punchInController);
router.post("/attendance/punch-out", punchOutController);
router.get("/attendance/my-records", listMyAttendance);
router.get("/attendance/my-summary", getMyAttendanceSummary);

// Manager/HR view of a direct report or, for HR/Admin, any employee.
router.get("/employee/:empNo/attendance", requireEmployeeOwnership("empNo", { allowManagerOfTarget: true }), listAttendanceForEmployee);
router.get("/employee/:empNo/attendance-summary", requireEmployeeOwnership("empNo", { allowManagerOfTarget: true }), getAttendanceSummaryForEmployee);

// HR/Admin only: org-wide today's-status report.
router.get("/attendance/org-overview", requireRole(Role.HR, Role.ADMIN), getOrgAttendanceOverviewController);
router.get("/attendance/org-dashboard", requireRole(Role.HR, Role.ADMIN), getOrgDashboardStatsController);

export default router;
