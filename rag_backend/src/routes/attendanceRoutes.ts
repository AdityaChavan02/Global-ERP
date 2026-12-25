import { stampCache } from "../middleware/stampCache";
import { rateLimit } from "../middleware/security";
import { listDeviceCommands, createDeviceCommand, retryDeviceCommand } from "../controllers/deviceCommandsController";
import { officeShiftController } from "../controllers/officeShiftController";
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
    exportAttendanceRecordsController,
    createRegularisationController,
    listMyRegularisationsController,
    listManagerRegularisationsController,
    decideRegularisationController,
    editRegularisationController,
    raiseTeamRegularisationController,
    createHrRegularisationController, listUndoableRegularisationsController, reverseRegularisationController, confirmShiftKindController,
} from "../controllers/attendanceController";
import {
    listDevices, createDevice, updateDevice, testPollDevice,
    listEnrollments, createEnrollment, deleteEnrollment,
    ingestDeviceEvents, listUnmappedPunches, unmappedHistory, reconcileNow,
    listDeviceUsers, listUnenrolledEmployees, repullDeviceRoster, remapPunchCode,
} from "../controllers/biometricAttendanceController";
import {
    getMonthlyRegisterController,
    exportMonthlyRegisterController,
    exportAttendanceWorkbookController,
    getEmployeeRegisterController,
    exportEmployeeRegisterController,
} from "../controllers/attendanceRegisterController";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, requireHrDepartment, loadEmployeeContext } from "../middleware/rbac";
import { requireManagerOrAbove } from "../middleware/accessScope";
import { requireArea, selfOrArea } from "../utils/areaAccess";
import { attendanceStamp } from "../services/attendancePulse";
import { getArrearsController, addArrearCreditController, deleteArrearCreditController } from "../controllers/arrearsController";
import { arrearsLedger } from "../services/arrears.service";


const router = Router();

const globalMiddlewares = [authMiddleware, requireAuth, loadEmployeeContext];

// Employee self-service (spec 6.4): punch in/out and view my own records.
router.post("/attendance/punch-in", ...globalMiddlewares, punchInController);
router.post("/attendance/punch-out", ...globalMiddlewares, punchOutController);
router.get("/attendance/office-shift", ...globalMiddlewares, officeShiftController);
router.get("/attendance/my-records", ...globalMiddlewares, listMyAttendance);
router.get("/attendance/my-summary", ...globalMiddlewares, getMyAttendanceSummary);

// #7b: attendance regularisation. Employee files + lists their own; the
// reporting manager (or HR) sees the pending queue and decides.
router.post("/attendance/regularisations", ...globalMiddlewares, createRegularisationController);
router.get("/attendance/regularisations/mine", ...globalMiddlewares, listMyRegularisationsController);
router.get("/attendance/regularisations/pending", ...globalMiddlewares, listManagerRegularisationsController);
router.patch("/attendance/regularisations/:id/times", ...globalMiddlewares, requireArea("attendance"), editRegularisationController);
router.patch("/attendance/regularisations/:id/decide", ...globalMiddlewares, decideRegularisationController);
// A department head asks for a correction for someone on their team (reason required); HR decides.
router.post("/attendance/team/:empNo/regularisation", ...globalMiddlewares, requireManagerOrAbove, raiseTeamRegularisationController);

// Manager/HR view of a direct report or, for HR, any employee.
const oneAttendance = selfOrArea("attendance", "empNo", { manager: true });
// A number that changes when any attendance changes; it carries nothing about anyone.
router.get("/attendance/pulse", authMiddleware, requireAuth, (_req, res) => { res.json({ stamp: attendanceStamp() }); });
router.get("/employee/:empNo/attendance", ...globalMiddlewares, oneAttendance, listAttendanceForEmployee);
router.get("/employee/:empNo/attendance-summary", ...globalMiddlewares, oneAttendance, getAttendanceSummaryForEmployee);

// Monthly register in the HR sheet layout (P/A/HA/WO/PH/LV + totals). HR and Senior see
// everyone; a manager sees only their own department; juniors have no team view.
// Arrears: weekly-off days worked, used against lost days, and what is left this financial year.
// A person's own arrear days (weekly offs worked and still unused). Only ever the signed-in person.
router.get("/attendance/me/arrears", ...globalMiddlewares, async (req: any, res: any) => {
    try {
        const empno = req.employee?.EMPNO;
        if (!empno) return res.json({ success: true, data: null });
        const now = new Date();
        const position = (await arrearsLedger([empno], now.getFullYear(), now.getMonth() + 1)).get(empno) ?? null;
        return res.json({ success: true, data: position ? { available: position.current.closing, earnedThisMonth: position.current.earned, since: position.fyLabel } : null });
    } catch (e) {
        console.error("My arrears error:", e);
        return res.status(500).json({ success: false, message: "We couldn't work out arrears just now. Please try again." });
    }
});
router.get("/attendance/arrears", ...globalMiddlewares, requireArea("attendance"), getArrearsController);

router.post("/attendance/arrears/credits", ...globalMiddlewares, requireArea("attendance"), addArrearCreditController);
router.delete("/attendance/arrears/credits/:id", ...globalMiddlewares, requireArea("attendance"), deleteArrearCreditController);
router.get("/attendance/register", ...globalMiddlewares, requireManagerOrAbove, getMonthlyRegisterController);
router.get("/attendance/register/export", ...globalMiddlewares, requireManagerOrAbove, exportMonthlyRegisterController);
router.get("/attendance/workbook/export", ...globalMiddlewares, requireArea("attendance"), exportAttendanceWorkbookController);
router.get("/employee/:empNo/attendance/register", ...globalMiddlewares, oneAttendance, getEmployeeRegisterController);
router.get("/employee/:empNo/attendance/register/export", ...globalMiddlewares, oneAttendance, exportEmployeeRegisterController);

// HR only: biometric (eSSL) device registry, enroll-number map, batch
// ingest (LAN bridge / re-import), unmapped-punch queue and reconcile.
// The device itself pushes to /iclock/* with no auth (iclock.routes.ts).
router.get("/attendance/biometric/devices", ...globalMiddlewares, requireArea("attendance"), listDevices);
router.post("/attendance/biometric/devices", ...globalMiddlewares, requireArea("attendance"), createDevice);
router.patch("/attendance/biometric/devices/:id", ...globalMiddlewares, requireArea("attendance"), updateDevice);
router.post("/attendance/biometric/devices/:id/test-poll", ...globalMiddlewares, requireArea("attendance"), testPollDevice);
router.get("/attendance/biometric/enrollments", ...globalMiddlewares, requireArea("attendance"), listEnrollments);
router.post("/attendance/biometric/enrollments", ...globalMiddlewares, requireArea("attendance"), createEnrollment);
router.delete("/attendance/biometric/enrollments/:id", ...globalMiddlewares, requireArea("attendance"), deleteEnrollment);
router.get("/attendance/biometric/device-users", ...globalMiddlewares, requireArea("attendance"), listDeviceUsers);
router.get("/attendance/biometric/commands", ...globalMiddlewares, requireArea("attendance"), listDeviceCommands);
router.post("/attendance/biometric/commands", ...globalMiddlewares, requireArea("attendance"), rateLimit({ windowMs: 60_000, max: 30 }), createDeviceCommand);
router.post("/attendance/biometric/commands/:id/retry", ...globalMiddlewares, requireArea("attendance"), rateLimit({ windowMs: 60_000, max: 30 }), retryDeviceCommand);
router.get("/attendance/biometric/unenrolled-employees", ...globalMiddlewares, requireArea("attendance"), listUnenrolledEmployees);
router.post("/attendance/biometric/devices/:id/repull-roster", ...globalMiddlewares, requireArea("attendance"), repullDeviceRoster);
router.get("/attendance/biometric/unmapped", ...globalMiddlewares, requireArea("attendance"), listUnmappedPunches);
router.get("/attendance/biometric/unmapped/history", ...globalMiddlewares, requireArea("attendance"), unmappedHistory);
router.post("/attendance/biometric/remap", ...globalMiddlewares, requireArea("attendance"), remapPunchCode);
router.post("/attendance/biometric/reconcile", ...globalMiddlewares, requireArea("attendance"), reconcileNow);
router.post("/attendance/device-events", ...globalMiddlewares, requireArea("attendance"), ingestDeviceEvents);

// HR only: org-wide today's-status report.
// Managers see their own department only (the controller narrows the rows); HR and Senior see everyone.
router.get("/attendance/org-overview", ...globalMiddlewares, requireManagerOrAbove, getOrgAttendanceOverviewController);
router.get("/attendance/org-dashboard", ...globalMiddlewares, requireArea("attendance"), getOrgDashboardStatsController);
router.get("/attendance/export", ...globalMiddlewares, requireArea("attendance"), exportAttendanceRecordsController);
// HR only: F5 compliance drawer detail for one employee.
router.get("/employee/:empNo/attendance-compliance", ...globalMiddlewares, oneAttendance, stampCache, getComplianceDetailController);
// HR only: directly correct an employee's attendance for a specific day.
router.get("/employee/:empNo/attendance/corrections", ...globalMiddlewares, requireArea("attendance"), listUndoableRegularisationsController);
router.post("/attendance/regularisations/:id/reverse", ...globalMiddlewares, requireArea("attendance"), rateLimit({ windowMs: 60_000, max: 30 }), reverseRegularisationController);
router.post("/employee/:empNo/attendance/regularise", ...globalMiddlewares, requireArea("attendance"), createHrRegularisationController);
router.post("/employee/:empNo/attendance/confirm-shift", ...globalMiddlewares, requireArea("attendance"), confirmShiftKindController);

export default router;
