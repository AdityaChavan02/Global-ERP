import { Response } from "express";
import { HrmsRequest, isHrDepartmentUser } from "../middleware/rbac";
import { punchIn, punchOut, listAttendance, getAttendanceSummary, getOrgAttendanceOverview, getOrgDashboardStats, getComplianceDetail, AttendanceValidationError } from "../services/attendance.service";
import {
    createRegularisation,
    createHrRegularisation,
    listMine as listMyRegularisations,
    listForManager as listManagerRegularisations,
    decideRegularisation,
    RegularisationError,
} from "../services/attendanceRegularisation.service";

export const punchInController = async (req: HrmsRequest, res: Response) => {
    try {
        if (!req.employee?.EMPNO) {
            return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
        }
        const record = await punchIn(req.employee.EMPNO);
        return res.status(200).json({ success: true, data: record });
    } catch (error: any) {
        if (error instanceof AttendanceValidationError) {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("Punch in error:", error);
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
};

export const punchOutController = async (req: HrmsRequest, res: Response) => {
    try {
        if (!req.employee?.EMPNO) {
            return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
        }
        const record = await punchOut(req.employee.EMPNO);
        return res.status(200).json({ success: true, data: record });
    } catch (error: any) {
        if (error instanceof AttendanceValidationError) {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("Punch out error:", error);
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
};

export const listMyAttendance = async (req: HrmsRequest, res: Response) => {
    if (!req.employee?.EMPNO) {
        return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
    }
    const { month, from, to } = req.query as { month?: string; from?: string; to?: string };
    const records = await listAttendance(req.employee.EMPNO, { month, from, to });
    return res.status(200).json({ success: true, data: records });
};

export const getMyAttendanceSummary = async (req: HrmsRequest, res: Response) => {
    try {
        if (!req.employee?.EMPNO) {
            return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
        }
        const { month } = req.query as { month?: string };
        const summary = await getAttendanceSummary(req.employee.EMPNO, month as string);
        return res.status(200).json({ success: true, data: summary });
    } catch (error: any) {
        if (error instanceof AttendanceValidationError) {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("Get attendance summary error:", error);
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
};

// HR/manager view of a specific employee's attendance (spec 5.9-5.11).
export const listAttendanceForEmployee = async (req: HrmsRequest, res: Response) => {
    const { empNo } = req.params;
    const { month, from, to } = req.query as { month?: string; from?: string; to?: string };
    const records = await listAttendance(empNo as string, { month, from, to });
    return res.status(200).json({ success: true, data: records });
};

export const getAttendanceSummaryForEmployee = async (req: HrmsRequest, res: Response) => {
    try {
        const { empNo } = req.params;
        const { month } = req.query as { month?: string };
        const summary = await getAttendanceSummary(empNo as string, month as string);
        return res.status(200).json({ success: true, data: summary });
    } catch (error: any) {
        if (error instanceof AttendanceValidationError) {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("Get attendance summary for employee error:", error);
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
};

// HR/Admin-only org-wide report: today's status for every active employee
// plus this month's red-day count. No punch in/out here, that's an
// individual employee action on their own page.
export const getOrgAttendanceOverviewController = async (_req: HrmsRequest, res: Response) => {
    const overview = await getOrgAttendanceOverview();
    return res.status(200).json({ success: true, data: overview });
};

// HR/Admin-only dashboard summary: today's present/absent/on-leave/late/
// early-out counts, a 30-day late-comers leaderboard, and gender headcount.
export const getOrgDashboardStatsController = async (_req: HrmsRequest, res: Response) => {
    const stats = await getOrgDashboardStats();
    return res.status(200).json({ success: true, data: stats });
};

// F5: HR/Admin-only compliance drawer detail for one employee - summary
// counts, calendar heat strip, present/late/absent bar data, and a
// 6-month score trend.
export const getComplianceDetailController = async (req: HrmsRequest, res: Response) => {
    const { empNo } = req.params;
    const { month } = req.query as { month?: string };
    const detail = await getComplianceDetail(empNo as string, month);
    return res.status(200).json({ success: true, data: detail });
};

// ── #7b: attendance regularisation ──────────────────────────────────────

export const createRegularisationController = async (req: HrmsRequest, res: Response) => {
    try {
        if (!req.employee?.EMPNO) {
            return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
        }
        const { date, requestedPunchIn, requestedPunchOut, note } = req.body as {
            date?: string; requestedPunchIn?: string; requestedPunchOut?: string; note?: string;
        };
        if (!date) return res.status(400).json({ success: false, message: "date is required." });
        const row = await createRegularisation(req.employee.EMPNO, {
            date, requestedPunchIn: requestedPunchIn ?? null, requestedPunchOut: requestedPunchOut ?? null, note: note ?? "",
        });
        return res.status(201).json({ success: true, data: row });
    } catch (error) {
        if (error instanceof RegularisationError) {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("Create regularisation error:", error);
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
};

export const listMyRegularisationsController = async (req: HrmsRequest, res: Response) => {
    if (!req.employee?.EMPNO) {
        return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
    }
    const data = await listMyRegularisations(req.employee.EMPNO);
    return res.status(200).json({ success: true, data });
};

export const listManagerRegularisationsController = async (req: HrmsRequest, res: Response) => {
    if (!req.employee?.EMPNO) {
        return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
    }
    const data = await listManagerRegularisations(req.employee.EMPNO);
    return res.status(200).json({ success: true, data });
};

export const decideRegularisationController = async (req: HrmsRequest, res: Response) => {
    try {
        if (!req.employee?.EMPNO) {
            return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
        }
        const { decision, remark } = req.body as { decision?: string; remark?: string };
        if (decision !== "APPROVED" && decision !== "REJECTED") {
            return res.status(400).json({ success: false, message: "decision must be APPROVED or REJECTED." });
        }
        const row = await decideRegularisation(
            req.params.id as string,
            { empno: req.employee.EMPNO, isHr: isHrDepartmentUser(req) },
            decision,
            remark,
        );
        return res.status(200).json({ success: true, data: row });
    } catch (error) {
        if (error instanceof RegularisationError) {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("Decide regularisation error:", error);
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
};

export const createHrRegularisationController = async (req: HrmsRequest, res: Response) => {
    try {
        if (!req.employee?.EMPNO) {
            return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
        }
        const targetEmpno = req.params.empNo as string;
        const { date, requestedPunchIn, requestedPunchOut, note } = req.body as {
            date?: string; requestedPunchIn?: string; requestedPunchOut?: string; note?: string;
        };
        if (!date) return res.status(400).json({ success: false, message: "date is required." });
        const row = await createHrRegularisation(req.employee.EMPNO, targetEmpno, {
            date, requestedPunchIn: requestedPunchIn ?? null, requestedPunchOut: requestedPunchOut ?? null, note: note ?? "",
        });
        return res.status(201).json({ success: true, data: row });
    } catch (error) {
        if (error instanceof RegularisationError) {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("HR regularisation error:", error);
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
};
