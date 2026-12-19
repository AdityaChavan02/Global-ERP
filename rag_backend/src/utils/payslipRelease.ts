/**
 * A month's payslip is released to the employee only once the month is over and the 5th of the next month has passed
 * (from the 6th, India time: the payslip of December is held until 5 January has passed). Payroll staff still see everyone else's on the payroll screens as soon as they are made, but nobody sees their own current month early.
 */
export function payslipReleaseDate(month: number, year: number): { y: number; m: number; d: number } {
    return month >= 12 ? { y: year + 1, m: 1, d: 6 } : { y: year, m: month + 1, d: 6 };
}

export function payslipReleased(month: number, year: number, now: Date = new Date()): boolean {
    const ist = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
    const r = payslipReleaseDate(month, year);
    const today = ist.getFullYear() * 10000 + (ist.getMonth() + 1) * 100 + ist.getDate();
    return today >= r.y * 10000 + r.m * 100 + r.d;
}

export const PAYSLIP_HELD_MESSAGE = "This payslip is not available yet. A month's payslip opens from the 6th of the next month.";

/** Released, and not older than the month employees may see from (Policy Configuration: payslips visible from). */
export async function payslipOpen(month: number, year: number): Promise<boolean> {
    const from = String((await PolicyConfigService.get<string>("payroll.payslips.visible_from")) || "");
    return payslipReleased(month, year) && `${year}-${String(month).padStart(2, "0")}` >= from;
}

import type { HrmsRequest } from "../middleware/rbac";
import { payrollLevelFor } from "./areaAccess";
import { PolicyConfigService } from "../services/policyConfig.service";

/**
 * Only payroll, and only for someone else's payslip, may open the current month early (to check the run). Nobody sees
 * their own payslip for the month before it is released, whatever access they hold.
 */
export async function seesEarly(req: HrmsRequest, ofEmpNo: string): Promise<boolean> {
    const mine = String(req.user?.employee_id ?? req.user?.empno ?? "") === ofEmpNo;
    return !mine && (await payrollLevelFor(req)) !== null;
}
