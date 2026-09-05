import { Router } from "express";
import {
    punchInController,
    punchOutController,
    listMyAttendance,
    getMyAttendanceSummary,
    listAttendanceForEmployee,
    getAttendanceSummaryForEmployee,
    getOrgAttendanceOverviewController,
    getOrgDashboardStatsController,
    getComplianceDetailController,
} from "../controllers/attendanceController";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, requireHrDepartment, loadEmployeeContext, requireEmployeeOwnership } from "../middleware/rbac";

const router = Router();

const globalMiddlewares = [authMiddleware, requireAuth, loadEmployeeContext];

// Employee self-service (spec 6.4): punch in/out and view my own records.
router.post("/attendance/punch-in", ...globalMiddlewares, punchInController);
router.post("/attendance/punch-out", ...globalMiddlewares, punchOutController);
router.get("/attendance/my-records", ...globalMiddlewares, listMyAttendance);
router.get("/attendance/my-summary", ...globalMiddlewares, getMyAttendanceSummary);

// Manager/HR view of a direct report or, for HR, any employee.
router.get("/employee/:empNo/attendance", ...globalMiddlewares, requireEmployeeOwnership("empNo", { allowManagerOfTarget: true }), listAttendanceForEmployee);
router.get("/employee/:empNo/attendance-summary", ...globalMiddlewares, requireEmployeeOwnership("empNo", { allowManagerOfTarget: true }), getAttendanceSummaryForEmployee);

// HR only: org-wide today's-status report.
router.get("/attendance/org-overview", ...globalMiddlewares, requireHrDepartment, getOrgAttendanceOverviewController);
router.get("/attendance/org-dashboard", ...globalMiddlewares, requireHrDepartment, getOrgDashboardStatsController);
// HR only: F5 compliance drawer detail for one employee.
router.get("/employee/:empNo/attendance-compliance", ...globalMiddlewares, requireHrDepartment, getComplianceDetailController);

export default router;
