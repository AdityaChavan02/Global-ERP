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

const globalMiddlewares = [authMiddleware, requireAuth, loadEmployeeContext];

// Employee self-service (spec 6.4): punch in/out and view my own records.
router.post("/attendance/punch-in", ...globalMiddlewares, punchInController);
router.post("/attendance/punch-out", ...globalMiddlewares, punchOutController);
router.get("/attendance/my-records", ...globalMiddlewares, listMyAttendance);
router.get("/attendance/my-summary", ...globalMiddlewares, getMyAttendanceSummary);

// Manager/HR view of a direct report or, for HR/Admin, any employee.
router.get("/employee/:empNo/attendance", ...globalMiddlewares, requireEmployeeOwnership("empNo", { allowManagerOfTarget: true }), listAttendanceForEmployee);
router.get("/employee/:empNo/attendance-summary", ...globalMiddlewares, requireEmployeeOwnership("empNo", { allowManagerOfTarget: true }), getAttendanceSummaryForEmployee);

// HR/Admin only: org-wide today's-status report.
router.get("/attendance/org-overview", ...globalMiddlewares, requireRole(Role.HR, Role.ADMIN), getOrgAttendanceOverviewController);
router.get("/attendance/org-dashboard", ...globalMiddlewares, requireRole(Role.HR, Role.ADMIN), getOrgDashboardStatsController);

export default router;
