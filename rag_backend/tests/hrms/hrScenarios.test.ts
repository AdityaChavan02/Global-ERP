import { describe, it, expect } from "vitest";
import { calculatePayslip } from "../../src/utils/payroll/payslipCalculator";
import { overtimeHoursForDay } from "../../src/utils/payrollRules";
import { validatePolicyValue } from "../../src/services/policyConfig.service";
import { titleCaseRole, roleTitleKey } from "../../src/utils/titleCase";
import { birthMonthDay } from "../../src/utils/birthday";
import { applySandwichRule, summariseCells, DayCell } from "../../src/utils/attendanceRegisterCore";
import { runArrearsYear } from "../../src/services/arrears.service";
import { runLeaveLedger } from "../../src/services/payrollLedger.service";
import { shiftPunches } from "../../src/utils/punchPairing";

const emp = { empNo: "E1", employeeName: "Test", designation: "x", department: "y" };
const structure = (gross: number) => ({
    basic: gross * 0.5, hra: gross * 0.25, conveyance: 1600, medical: 1250,
    flexi: gross - gross * 0.75 - 2850, gross, pt: 200, pfEnabled: true, esiEmployee: 1, esiEmployer: 1,
});
const c = (code: DayCell["code"], extra: Partial<DayCell> = {}): DayCell => ({ code, ...extra });

describe("HR scenario: pay figures when Policy Configuration is changed", () => {
    it("professional tax: February amount, and switched off", () => {
        const feb = calculatePayslip(240000, 28, 0, emp, 2, 2027, { structure: structure(20000), payPolicy: { ptMonthly: 200, ptFebruary: 300 } });
        expect(feb.pt).toBe(300);
        const jan = calculatePayslip(240000, 31, 0, emp, 1, 2027, { structure: structure(20000), payPolicy: { ptMonthly: 200, ptFebruary: 300 } });
        expect(jan.pt).toBe(200);
        const off = calculatePayslip(240000, 31, 0, emp, 1, 2027, { structure: structure(20000), payPolicy: { ptEnabled: false } });
        expect(off.pt).toBe(0);
    });

    it("no professional tax when the person was paid for no day", () => {
        const p = calculatePayslip(240000, 30, 30, emp, 6, 2027, { structure: structure(20000) });
        expect(p.pt).toBe(0);
        expect(p.netPayable).toBeLessThanOrEqual(0);
    });

    it("ESI follows the ceiling HR sets", () => {
        const base = { structure: structure(25000) };
        expect(calculatePayslip(300000, 30, 0, emp, 6, 2027, { ...base, payPolicy: { esiCeiling: 21000 } }).esi).toBe(0);
        const raised = calculatePayslip(300000, 30, 0, emp, 6, 2027, { ...base, payPolicy: { esiCeiling: 30000 } });
        expect(raised.esi).toBe(187.5); // 0.75% of 25,000
        expect(calculatePayslip(300000, 30, 0, emp, 6, 2027, { ...base, payPolicy: { esiCeiling: 30000, esiEnabled: false } }).esi).toBe(0);
    });

    it("ESI rate change flows through", () => {
        const p = calculatePayslip(240000, 30, 0, emp, 6, 2027, { structure: structure(20000), esiRates: { employee: 0.01, employer: 0.04 }, payPolicy: { esiCeiling: 21000 } });
        expect(p.esi).toBe(200);
        expect(p.employerEsi).toBe(800);
    });

    it("contract workers never get ESI or PF", () => {
        const p = calculatePayslip(120000, 30, 0, { ...emp, employmentType: "CONTRACTOR_LABOR" }, 6, 2027, {
            structure: { ...structure(10000), pfEnabled: false }, payPolicy: { esiCeiling: 21000 },
        });
        expect(p.esi).toBe(0);
        expect(p.epf).toBe(0);
    });

    it("PF can be switched off and its ceiling and cap edited", () => {
        const on = calculatePayslip(240000, 30, 0, emp, 6, 2027, { structure: structure(40000) });
        expect(on.epf).toBe(1800);
        const off = calculatePayslip(240000, 30, 0, emp, 6, 2027, { structure: structure(40000), payPolicy: { pfEnabled: false } });
        expect(off.epf).toBe(0);
        const edited = calculatePayslip(840000, 30, 0, emp, 6, 2027, { structure: structure(70000), pfPolicy: { wageCeilingMonthly: 30000, capMonthly: 3600, rate: 0.12 } });
        expect(edited.epf).toBe(3600);
        const below = calculatePayslip(120000, 30, 0, emp, 6, 2027, { structure: structure(20000), pfPolicy: { wageCeilingMonthly: 15000, capMonthly: 1800, rate: 0.12 } });
        expect(below.epf).toBe(1200); // basic 10,000 is under the ceiling: 12%
    });

    it("overtime: switch off and the hours-in-a-day divisor", () => {
        const opts = { structure: structure(30000), overtimeEligible: true, otHours: 10 };
        const on = calculatePayslip(360000, 30, 0, emp, 6, 2027, opts);
        expect(on.overtime).toBe(Math.round((30000 / 30 / 8) * 10)); // 1250
        const off = calculatePayslip(360000, 30, 0, emp, 6, 2027, { ...opts, payPolicy: { overtimeEnabled: false } });
        expect(off.overtime).toBe(0);
        const ten = calculatePayslip(360000, 30, 0, emp, 6, 2027, { ...opts, payPolicy: { overtimeHoursPerDay: 10 } });
        expect(ten.overtime).toBe(1000);
    });

    it("blank or broken inputs never give a NaN payslip", () => {
        const p = calculatePayslip(NaN, NaN, NaN, emp, 6, 2027, {});
        for (const v of [p.grossEarnings, p.netPayable, p.totalDeductions, p.paidDays, p.esi, p.epf, p.pt]) expect(Number.isFinite(v)).toBe(true);
        const z = calculatePayslip(0, 30, 0, emp, 6, 2027, {});
        expect(z.grossEarnings).toBe(0);
    });

    it("more days lost than the month has pays zero, not a negative", () => {
        const p = calculatePayslip(240000, 30, 45, emp, 6, 2027, { structure: structure(20000) });
        expect(p.lopDays).toBe(30);
        expect(p.paidDays).toBe(0);
        expect(p.grossEarnings).toBe(0);
    });
});

describe("HR scenario: full-day (day + night) workers", () => {
    it("a 24 hour day is 16 overtime hours over 8 regular", () => {
        expect(overtimeHoursForDay({ eligible: true, thresholdHours: 8, hoursWorked: 24 })).toBe(16);
        expect(overtimeHoursForDay({ eligible: true, thresholdHours: 8, hoursWorked: 12 })).toBe(4);
        expect(overtimeHoursForDay({ eligible: true, thresholdHours: 8, hoursWorked: 6 })).toBe(0);
        expect(overtimeHoursForDay({ eligible: false, thresholdHours: 8, hoursWorked: 24 })).toBe(0);
    });

    it("a day of 24 hours pays one day plus two days of overtime", () => {
        const perDay = 30000 / 30;
        const p = calculatePayslip(360000, 30, 0, { ...emp, employmentType: "CONTRACTOR_LABOR" }, 6, 2027, {
            structure: { ...structure(30000), pfEnabled: false }, overtimeEligible: true, otHours: 16,
        });
        expect(p.overtime).toBe(Math.round((perDay / 8) * 16)); // 16 hours = 2 days of pay
    });

    it("both pairs of scans are found; a worker who only did the day shift has one pair", () => {
        const t = (d: string, h: string) => ({ punchAt: new Date(`${d}T${h}:00+05:30`) });
        const full = [t("2026-11-10", "08:00"), t("2026-11-10", "20:00"), t("2026-11-10", "20:01"), t("2026-11-11", "08:00")];
        expect(shiftPunches(full, "2026-11-10", "DOUBLE").pairs).toHaveLength(2);
        const half = [t("2026-11-12", "08:00"), t("2026-11-12", "20:00")];
        const r = shiftPunches(half, "2026-11-12", "DOUBLE");
        expect(r.pairs).toHaveLength(1);
        expect(r.pairs[0].outAt).not.toBeNull();
    });

    it("a missing scan leaves an open pair instead of inventing hours", () => {
        const t = (d: string, h: string) => ({ punchAt: new Date(`${d}T${h}:00+05:30`) });
        const r = shiftPunches([t("2026-11-10", "08:00"), t("2026-11-10", "20:00"), t("2026-11-10", "20:01")], "2026-11-10", "DOUBLE");
        expect(r.pairs).toHaveLength(2);
        expect(r.pairs[1].outAt).toBeNull();
    });
});

describe("HR scenario: the worst months", () => {
    it("someone absent every day of a 30 day month loses all 30 days", () => {
        const cells = Array.from({ length: 30 }, () => c("A"));
        const t = summariseCells(cells);
        expect(t.ab).toBe(30);
        expect(t.pr).toBe(0);
    });

    it("someone who joined on the 20th is not marked absent, and no Thursday before joining is judged", () => {
        const cells = [c(""), c(""), c("WO"), c(""), c("P"), c("P")];
        applySandwichRule(cells);
        const t = summariseCells(cells);
        expect(t.ab).toBe(0);
        expect(t.offLoss).toBe(0);
    });

    it("absent on Wednesday and the Monday after a Thursday-Friday-Saturday-Sunday run: the whole run is lost", () => {
        const cells = [c("A"), c("WO"), c("PH"), c("PH"), c("PH"), c("A")];
        applySandwichRule(cells);
        expect(summariseCells(cells).offLoss).toBe(4);
    });

    it("a half day on either side of a Thursday does not lose it", () => {
        const cells = [c("HA"), c("WO"), c("A")];
        applySandwichRule(cells);
        expect(summariseCells(cells).offLoss).toBe(0);
    });

    it("a month of 30 absent days with 10 arrears and 3 leave leaves 17 days of loss of pay", () => {
        const arrears = runArrearsYear([{ year: 2026, month: 12, earned: 10, absences: 30 }]);
        expect(arrears[0].adjusted).toBe(10);
        const leave = runLeaveLedger(3, [{ year: 2026, month: 12, generated: 0, entryUtilised: null, leaveDays: 0, lostAfterArrears: 30 - arrears[0].adjusted, autoAdjust: true }]);
        expect(leave[0].adjusted).toBe(3);
        expect(leave[0].lop).toBe(17);
        expect(leave[0].closing).toBe(0);
    });

    it("with the leave adjustment switched off the lost days stay as loss of pay", () => {
        const [m] = runLeaveLedger(10, [{ year: 2026, month: 12, generated: 1, entryUtilised: null, leaveDays: 0, lostAfterArrears: 4, autoAdjust: false }]);
        expect(m.adjusted).toBe(0);
        expect(m.lop).toBe(4);
        expect(m.closing).toBe(11);
    });

    it("a person with a negative leave balance is never adjusted further", () => {
        const [m] = runLeaveLedger(-2, [{ year: 2026, month: 12, generated: 1, entryUtilised: null, leaveDays: 0, lostAfterArrears: 2, autoAdjust: true }]);
        expect(m.adjusted).toBe(0);
        expect(m.lop).toBe(2);
    });
});

describe("HR scenario: typing into settings and roles", () => {
    it("settings reject nonsense", () => {
        expect(validatePolicyValue("ctc.pf_employee_percent_of_basic_da", 12)).toMatch(/fraction/);
        expect(validatePolicyValue("ctc.pf_employee_percent_of_basic_da", 0.12)).toBeNull();
        expect(validatePolicyValue("attendance.class.office.start_time", "9:30am")).toMatch(/24-hour/);
        expect(validatePolicyValue("attendance.class.office.start_time", "09:30")).toBeNull();
        expect(validatePolicyValue("attendance.class.office.start_time", "25:00")).toMatch(/24-hour/);
        expect(validatePolicyValue("bonus.pay_from_day", 32)).toMatch(/1 and 31/);
        expect(validatePolicyValue("leave.cl.monthly_accrual", -1)).toMatch(/negative/);
        expect(validatePolicyValue("leave.cl.monthly_accrual", "one")).toMatch(/number/);
        expect(validatePolicyValue("leave.cl.enabled", "yes")).toMatch(/on or off/);
        expect(validatePolicyValue("payroll.pt.february_amount", 300)).toBeNull();
        expect(validatePolicyValue("payroll.pt.february_amount", 999999)).toMatch(/too high/);
        expect(validatePolicyValue("not.a.setting", 1)).toMatch(/Unknown/);
        expect(validatePolicyValue("notification.birthday.lead_days", "3,1")).toMatch(/list/);
        expect(validatePolicyValue("notification.birthday.lead_days", [3, 1])).toBeNull();
        expect(validatePolicyValue("payroll.overtime_hours_per_day_divisor", 0)).toMatch(/1 and 24/);
    });

    it("role titles get a capital first letter on every word", () => {
        expect(titleCaseRole("design engineer")).toBe("Design Engineer");
        expect(titleCaseRole("  qa/qc   engineer ")).toBe("Qa/Qc Engineer");
        expect(titleCaseRole("BIM modeller")).toBe("BIM Modeller");
        expect(titleCaseRole("site-engineer (trainee)")).toBe("Site-Engineer (Trainee)");
        expect(titleCaseRole("")).toBe("");
        expect(roleTitleKey("Design Engineer")).toBe(roleTitleKey("design  engineer"));
    });

    it("dates of birth in the formats HR types", () => {
        expect(birthMonthDay("1990-11-16")).toEqual({ m: 11, d: 16 });
        expect(birthMonthDay("16-11-1990")).toEqual({ m: 11, d: 16 });
        expect(birthMonthDay("16/11/1990")).toEqual({ m: 11, d: 16 });
        expect(birthMonthDay("sometime in November")).toBeNull();
        expect(birthMonthDay(null)).toBeNull();
    });
});
