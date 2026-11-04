import { LeaveType } from "@prisma/client";
import prisma from "../prisma/client";
import { PolicyConfigService } from "./policyConfig.service";
import { getCurrentSalaryStructure } from "./salaryStructure.service";

export class ExitSettlementError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "ExitSettlementError";
    }
}

export interface SettlementSuggestion {
    lines: Record<string, number>;
    basis: string[];
}

/**
 * F12: derive the figures that go on the Full and Final Settlement form
 * from the records the company already holds - the salary structure,
 * attendance in the final month, and the leave balance - so HR does not
 * re-key them. Everything is a suggestion the HR user can override on the
 * form; nothing here writes to the settlement itself.
 *
 * Bases (all deliberately simple and stated on the form):
 *  - Salary payable: (annual gross / 365) x days from the 1st of the last
 *    working month up to and including the last working day.
 *  - Leave encashment: unused earned leave (accrued + carried forward -
 *    used - pending) x (annual basic / 365).
 *  - Gratuity: paid only at >= 5 completed years - last basic monthly x
 *    15 / 26 x completed years.
 */
export async function getSettlementSuggestion(empNo: string): Promise<SettlementSuggestion> {
    const [employee, exitCase, salary] = await Promise.all([
        prisma.employee.findUnique({ where: { EMPNO: empNo } }),
        prisma.exitCase.findUnique({ where: { employeeId: empNo } }),
        getCurrentSalaryStructure(empNo),
    ]);

    if (!employee) {
        throw new ExitSettlementError("No employee found for that number.");
    }
    if (!salary) {
        throw new ExitSettlementError("This employee has no salary structure on record - enter the figures by hand.");
    }

    const lwdRaw = exitCase?.lastWorkingDay || null;
    const lwd = lwdRaw ? new Date(lwdRaw) : null;
    if (!lwd || Number.isNaN(lwd.getTime())) {
        throw new ExitSettlementError("Set the last working day on the exit case first.");
    }

    const basis: string[] = [];
    const lines: Record<string, number> = {};
    const round = (n: number) => Math.round(n * 100) / 100;

    const perDayGross = salary.grossAnnual / 365;
    const perDayBasic = salary.basicAnnual / 365;

    // Salary payable for the final month, up to the last working day.
    const payableDays = lwd.getUTCDate();
    const salaryPayable = round(perDayGross * payableDays);
    lines["Salary payable (days)"] = salaryPayable;
    basis.push(`Salary payable: ${payableDays} day(s) of the final month x Rs. ${round(perDayGross)}/day (annual gross / 365).`);

    // Leave encashment on unused earned leave.
    const elBalance = await prisma.leaveBalance.findUnique({
        where: { employeeId_leaveType: { employeeId: empNo, leaveType: LeaveType.EL } },
    });
    const unusedEl = elBalance
        ? Math.max(0, elBalance.accrued + elBalance.carriedForward - elBalance.used - elBalance.pending)
        : 0;
    if (await PolicyConfigService.get<boolean>("leave.encashment.enabled")) {
        const leaveEncashment = round(unusedEl * perDayBasic);
        lines["Leave encashment"] = leaveEncashment;
        basis.push(`Leave encashment: ${round(unusedEl)} unused earned-leave day(s) x Rs. ${round(perDayBasic)}/day (annual basic / 365).`);
    }

    // Gratuity - only once five years are completed.
    const doj = employee.dateOfJoining ? new Date(employee.dateOfJoining) : null;
    if (doj && !Number.isNaN(doj.getTime())) {
        const completedYears = Math.floor((lwd.getTime() - doj.getTime()) / (365.25 * 24 * 60 * 60 * 1000));
        if (completedYears >= 5) {
            const lastBasicMonthly = salary.basicAnnual / 12;
            const gratuity = round((lastBasicMonthly * 15 / 26) * completedYears);
            lines["Gratuity"] = gratuity;
            basis.push(`Gratuity: ${completedYears} completed year(s) x last basic monthly Rs. ${round(lastBasicMonthly)} x 15 / 26.`);
        } else {
            basis.push(`Gratuity: not payable (${completedYears} completed year(s), needs 5).`);
        }
    }

    return { lines, basis };
}
