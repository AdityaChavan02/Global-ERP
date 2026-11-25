import { Response } from "express";
import { AuthRequest } from "../middleware/authMiddleware";
import { PolicyConfigService } from "../services/policyConfig.service";

/** GET /api/attendance/office-shift - the office shift and the late / short-leave times in force (not personal data). */
export const officeShiftController = async (_req: AuthRequest, res: Response) => {
    const [start, end, grace, cutoff, freeLates, shortLeaveAt, shortLeaves] = await Promise.all([
        PolicyConfigService.get<string>("attendance.class.office.start_time"),
        PolicyConfigService.get<string>("attendance.class.office.end_time"),
        PolicyConfigService.get<number>("attendance.shift.grace_minutes"),
        PolicyConfigService.get<string>("attendance.late.cutoff_time"),
        PolicyConfigService.get<number>("attendance.late.free_minor_days"),
        PolicyConfigService.get<string>("attendance.short_leave.cutoff_time"),
        PolicyConfigService.get<number>("attendance.short_day.monthly_allowance"),
    ]);
    return res.json({ success: true, start, end, graceMinutes: grace, lateCutoff: cutoff, freeLatesPerMonth: freeLates, shortLeaveFrom: shortLeaveAt, shortLeavesPerMonth: shortLeaves });
};
