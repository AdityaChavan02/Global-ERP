import { Response } from "express";
import prisma from "../prisma/client";
import { HrmsRequest } from "../middleware/rbac";
import { PolicyConfigService } from "../services/policyConfig.service";
import { computeCtcBreakup } from "../services/salaryStructure.service";
import { diwaliLakshmiPujan } from "../utils/holidayRules";
import { bonusPeriodEnd, computeDiwaliBonus, isBonusEligible } from "../utils/bonusRules";

const ymd = (d: Date | null) =>
    d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` : null;

// GET /payroll/diwali-bonus?year=2026 - HR and Senior only. Not shown on payslips.
export const getDiwaliBonus = async (req: HrmsRequest, res: Response) => {
    try {
        const year = Number(req.query.year) || new Date().getFullYear();
        const [percent, maxMonths, payFromDay, payToDay] = await Promise.all([
            PolicyConfigService.get<number>("bonus.diwali_percent"),
            PolicyConfigService.get<number>("bonus.max_months"),
            PolicyConfigService.get<number>("bonus.pay_from_day"),
            PolicyConfigService.get<number>("bonus.pay_to_day"),
        ]);
        const d = diwaliLakshmiPujan(year);
        const bonusDate = new Date(d.year, d.month - 1, d.day);

        const employees = await prisma.employee.findMany({
            where: { deletedAt: null, status: { in: ["ACTIVE", "ON_LEAVE"] } },
            select: {
                EMPNO: true, name: true, department: true, dateOfJoining: true, exitDate: true, ctcPA: true,
                employeeClass: true, contractorId: true, employmentType: true,
            },
            orderBy: { EMPNO: "asc" },
        });
        const eligible = employees.filter(isBonusEligible);
        const structures = await prisma.salaryStructure.findMany({
            where: { employeeId: { in: eligible.map((e) => e.EMPNO) }, effectiveTo: null },
            select: { employeeId: true, grossAnnual: true },
        });
        const grossByEmp = new Map(structures.map((s) => [s.employeeId, s.grossAnnual]));

        const rows = [];
        for (const e of eligible) {
            let annual = grossByEmp.get(e.EMPNO) ?? 0;
            if (!annual) {
                const ctc = Number(String(e.ctcPA ?? "").replace(/[^\d.]/g, ""));
                if (ctc > 0) annual = (await computeCtcBreakup(ctc)).grossAnnual;
            }
            const r = computeDiwaliBonus({
                monthlySalary: annual / 12, joinDate: e.dateOfJoining, exitDate: e.exitDate, bonusDate,
                percent, maxMonths, payFromDay, payToDay,
            });
            rows.push({
                empNo: e.EMPNO, name: e.name, department: e.department,
                joinDate: ymd(e.dateOfJoining), monthlySalary: Math.round(annual / 12),
                periodFrom: ymd(r.from), periodTo: ymd(r.to), months: r.months,
                salaryForPeriod: r.salaryForPeriod, bonus: r.amount,
                note: annual ? null : "No salary on file",
            });
        }
        const first = computeDiwaliBonus({ monthlySalary: 1, joinDate: null, bonusDate, percent, maxMonths, payFromDay, payToDay });
        return res.status(200).json({
            success: true,
            data: {
                year,
                diwali: ymd(bonusDate),
                countedUpTo: ymd(bonusPeriodEnd(bonusDate)),
                payableFrom: ymd(first.payableFrom),
                payableTo: ymd(first.payableTo),
                percent, maxMonths,
                excluded: employees.length - eligible.length,
                total: rows.reduce((s, r) => s + r.bonus, 0),
                rows,
            },
        });
    } catch (error) {
        console.error("Diwali bonus error:", error);
        return res.status(500).json({ success: false, message: "Could not calculate the Diwali bonus." });
    }
};
