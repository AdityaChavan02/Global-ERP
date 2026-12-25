import { confirmShiftKind, ShiftConfirmError } from "../services/shiftConfirm.service";
import { Response } from "express";
import { HrmsRequest, isHrDepartmentUser } from "../middleware/rbac";
import { resolveVisibleEmpnos } from "../middleware/accessScope";
import { punchIn, punchOut, listAttendance, getAttendanceSummary, getOrgAttendanceOverview, getOrgDashboardStats, getComplianceDetail, exportAttendanceRecords, AttendanceValidationError } from "../services/attendance.service";
import {
    createRegularisation,
    createHrRegularisation, listUndoable, reverseRegularisation,
    listMine as listMyRegularisations,
    listForManager as listManagerRegularisations,
    decideRegularisation,
    editRequestedTimes,
    listForHr as listHrRegularisations,
    raiseForTeamMember,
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

// HR/Admin-only org-wide report: today's (or target date's) status for every active employee
// plus this month's red-day count.
export const getOrgAttendanceOverviewController = async (req: HrmsRequest, res: Response) => {
    const dateParam = typeof req.query.date === "string" ? req.query.date : undefined;
    const overview = await getOrgAttendanceOverview(dateParam);
    // HR and Senior see everyone; a manager sees only their own department.
    const visible = await resolveVisibleEmpnos(req);
    const rows = visible ? overview.filter((r) => visible.includes(r.empNo)) : overview;
    return res.status(200).json({ success: true, data: rows });
};

// HR/Admin-only dashboard summary: today's present/absent/on-leave/late/
// early-out counts, a 30-day late-comers leaderboard, and gender headcount.
export const getOrgDashboardStatsController = async (_req: HrmsRequest, res: Response) => {
    const stats = await getOrgDashboardStats();
    return res.status(200).json({ success: true, data: stats });
};

// F5: HR/Admin-only compliance drawer detail for one employee - summary
// counts, calendar heat strip, present/late/absent bar data, and timeframe compliance trend.
export const getComplianceDetailController = async (req: HrmsRequest, res: Response) => {
    const { empNo } = req.params;
    const { month, timeframe } = req.query as { month?: string; timeframe?: string };
    const detail = await getComplianceDetail(empNo as string, month, timeframe);
    return res.status(200).json({ success: true, data: detail });
};

// Export attendance records based on timeframe, company multiselect, and employee
export const exportAttendanceRecordsController = async (req: HrmsRequest, res: Response) => {
    try {
        const { from, to, companies, employeeId } = req.query as {
            from?: string;
            to?: string;
            companies?: string;
            employeeId?: string;
        };
        if (!from || !to) {
            return res.status(400).json({ success: false, message: "from and to dates are required." });
        }
        const compList = companies ? companies.split(",").map((s) => s.trim().toLowerCase()) : undefined;
        const records = await exportAttendanceRecords({
            from,
            to,
            companies: compList,
            employeeId: employeeId || undefined,
        });
        return res.status(200).json({ success: true, data: records });
    } catch (err: any) {
        console.error("Attendance export error:", err);
        return res.status(500).json({ success: false, message: "We couldn't export attendance records just now. Please try again." });
    }
};

// ── #7b: attendance regularisation ──────────────────────────────────────

export const createRegularisationController = async (req: HrmsRequest, res: Response) => {
    try {
        if (!req.employee?.EMPNO) {
            return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
        }
        const { date, requestedPunchIn, requestedPunchOut, clearPunchIn, clearPunchOut, note } = req.body as {
            date?: string; requestedPunchIn?: string; requestedPunchOut?: string; clearPunchIn?: boolean; clearPunchOut?: boolean; note?: string;
        };
        if (!date) return res.status(400).json({ success: false, message: "date is required." });
        const row = await createRegularisation(req.employee.EMPNO, {
            date, requestedPunchIn: requestedPunchIn ?? null, requestedPunchOut: requestedPunchOut ?? null, clearPunchIn: !!clearPunchIn, clearPunchOut: !!clearPunchOut, note: note ?? "",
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
    // HR sees what has been passed up to it; a department head sees their team's open requests.
    if (isHrDepartmentUser(req)) {
        return res.status(200).json({ success: true, data: await listHrRegularisations() });
    }
    if (!req.employee?.EMPNO) {
        return res.status(200).json({ success: true, data: [] });
    }
    const team = (await resolveVisibleEmpnos(req)) ?? [];
    const data = await listManagerRegularisations(req.employee.EMPNO, team);
    return res.status(200).json({ success: true, data });
};

export const editRegularisationController = async (req: HrmsRequest, res: Response) => {
    try {
        const by = req.employee?.EMPNO ?? req.user?.employee_id;
        if (!by) return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
        const data = await editRequestedTimes(req.params.id as string, by, req.body?.punchIn || undefined, req.body?.punchOut || undefined);
        return res.status(200).json({ success: true, data });
    } catch (error) {
        if (error instanceof RegularisationError) return res.status(400).json({ success: false, message: error.message });
        console.error("Edit regularisation error:", error);
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
};

export const decideRegularisationController = async (req: HrmsRequest, res: Response) => {
    try {
        const deciderEmpno = req.employee?.EMPNO ?? (isHrDepartmentUser(req) ? req.user?.employee_id : undefined);
        if (!deciderEmpno) {
            return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
        }
        const { decision, remark } = req.body as { decision?: string; remark?: string };
        if (decision !== "APPROVED" && decision !== "REJECTED") {
            return res.status(400).json({ success: false, message: "decision must be APPROVED or REJECTED." });
        }
        const row = await decideRegularisation(
            req.params.id as string,
            { empno: deciderEmpno, isHr: isHrDepartmentUser(req), teamEmpnos: (await resolveVisibleEmpnos(req)) ?? [] },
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

/** A department head asks for a correction for someone on their team (needs a reason); HR decides. */
export const raiseTeamRegularisationController = async (req: HrmsRequest, res: Response) => {
    try {
        const hod = req.employee?.EMPNO;
        const target = req.params.empNo as string;
        if (!hod) return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
        // A manager correcting their own day goes the same way as anyone's own correction (managers' go to the seniors).
        if (target === hod) {
            const own = req.body as { date?: string; requestedPunchIn?: string; requestedPunchOut?: string; clearPunchIn?: boolean; clearPunchOut?: boolean; note?: string };
            if (!own.date) return res.status(400).json({ success: false, message: "date is required." });
            const row = await createRegularisation(hod, { date: own.date, requestedPunchIn: own.requestedPunchIn ?? null, requestedPunchOut: own.requestedPunchOut ?? null, clearPunchIn: !!own.clearPunchIn, clearPunchOut: !!own.clearPunchOut, note: own.note ?? "" });
            return res.status(201).json({ success: true, data: row });
        }
        const team = await resolveVisibleEmpnos(req);
        if (team !== null && !team.includes(target)) {
            return res.status(403).json({ success: false, message: "You can only ask for corrections for people on your team." });
        }
        const { date, requestedPunchIn, requestedPunchOut, clearPunchIn, clearPunchOut, note } = req.body as {
            date?: string; requestedPunchIn?: string; requestedPunchOut?: string; clearPunchIn?: boolean; clearPunchOut?: boolean; note?: string;
        };
        if (!date) return res.status(400).json({ success: false, message: "date is required." });
        const row = await raiseForTeamMember(hod, target, { date, requestedPunchIn: requestedPunchIn ?? null, requestedPunchOut: requestedPunchOut ?? null, clearPunchIn: !!clearPunchIn, clearPunchOut: !!clearPunchOut, note: note ?? "" });
        return res.status(201).json({ success: true, data: row });
    } catch (error) {
        if (error instanceof RegularisationError) return res.status(400).json({ success: false, message: error.message });
        console.error("Team regularisation error:", error);
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
};

export const createHrRegularisationController = async (req: HrmsRequest, res: Response) => {
    try {
        // HR can correct a day even when the HR login has no Employee record; the
        // approver is then left empty and the correction is still recorded.
        const hrEmpno = req.employee?.EMPNO ?? null;
        const targetEmpno = req.params.empNo as string;
        const { date, requestedPunchIn, requestedPunchOut, clearPunchIn, clearPunchOut, note } = req.body as {
            date?: string; requestedPunchIn?: string; requestedPunchOut?: string; clearPunchIn?: boolean; clearPunchOut?: boolean; note?: string;
        };
        if (!date) return res.status(400).json({ success: false, message: "date is required." });
        const row = await createHrRegularisation(hrEmpno, targetEmpno, {
            date, requestedPunchIn: requestedPunchIn ?? null, requestedPunchOut: requestedPunchOut ?? null, clearPunchIn: !!clearPunchIn, clearPunchOut: !!clearPunchOut, note: note ?? "",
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

export const confirmShiftKindController = async (req: HrmsRequest, res: Response) => {
    try {
        const { date, to, kind, reason } = req.body as { date?: string; to?: string; kind?: string; reason?: string };
        if (!date || (kind !== "DAY" && kind !== "NIGHT")) return res.status(400).json({ success: false, message: "date and kind (DAY or NIGHT) are required." });
        const out = await confirmShiftKind({ actorEmpno: req.employee?.EMPNO ?? null, userId: (req as { user?: { id?: number } }).user?.id, empNo: req.params.empNo as string, from: date, to, kind, reason: reason ?? "" });
        return res.json({ success: true, data: out });
    } catch (error) {
        if (error instanceof ShiftConfirmError) return res.status(400).json({ success: false, message: error.message });
        console.error("Confirm shift error:", error);
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
};

export const listUndoableRegularisationsController = async (req: HrmsRequest, res: Response) => {
    const rows = await listUndoable(String(req.params.empNo));
    return res.json({ success: true, data: rows });
};

export const reverseRegularisationController = async (req: HrmsRequest, res: Response) => {
    try {
        await reverseRegularisation(String(req.params.id), req.employee?.EMPNO ?? null, String((req.body ?? {}).reason ?? ""));
        return res.json({ success: true });
    } catch (error) {
        if (error instanceof RegularisationError) return res.status(400).json({ success: false, message: error.message });
        console.error("Undo regularisation error:", error);
        return res.status(500).json({ success: false, message: "Internal server error." });
    }
};
