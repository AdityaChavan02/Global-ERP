import { describe, it, expect } from "vitest";
import { applySandwichRule, summariseCells, classifyDay, DayCell } from "../../src/utils/attendanceRegisterCore";
import { runArrearsYear, financialYearStart, fyLabel } from "../../src/services/arrears.service";
import { calculatePayslip } from "../../src/utils/payroll/payslipCalculator";

const c = (code: DayCell["code"], extra: Partial<DayCell> = {}): DayCell => ({ code, ...extra });

describe("weekly-off / holiday sandwich rule", () => {
    it("Thursday is unpaid when absent on both Wednesday and Friday", () => {
        const cells = [c("P"), c("A"), c("WO"), c("A"), c("P")];
        applySandwichRule(cells);
        expect(cells[2].unpaidOff).toBe(true);
        const t = summariseCells(cells);
        expect(t.wo).toBe(0);
        expect(t.offLoss).toBe(1);
    });

    it("Thursday stays paid when only one side is absent", () => {
        const cells = [c("P"), c("A"), c("WO"), c("P"), c("P")];
        applySandwichRule(cells);
        expect(cells[2].unpaidOff).toBeUndefined();
        expect(summariseCells(cells).wo).toBe(1);
    });

    it("a half day or leave beside the off day is not an absence", () => {
        const cells = [c("HA"), c("WO"), c("LV")];
        applySandwichRule(cells);
        expect(cells[1].unpaidOff).toBeUndefined();
    });

    it("a whole run of holidays is judged together (Diwali block)", () => {
        const cells = [c("A"), c("PH"), c("PH"), c("WO"), c("PH"), c("A")];
        applySandwichRule(cells);
        expect(cells.slice(1, 5).every((x) => x.unpaidOff)).toBe(true);
        const t = summariseCells(cells);
        expect(t.ph).toBe(0);
        expect(t.wo).toBe(0);
        expect(t.offLoss).toBe(4);
    });

    it("a block is paid if the person was present on either side", () => {
        const cells = [c("P"), c("PH"), c("PH"), c("A")];
        applySandwichRule(cells);
        expect(summariseCells(cells).ph).toBe(2);
    });

    it("days outside employment or in the future never count as absent", () => {
        const cells = [c(""), c("WO"), c("A")];
        applySandwichRule(cells);
        expect(cells[1].unpaidOff).toBeUndefined();
    });
});

describe("arrears earned from weekly offs worked", () => {
    it("counts 1 for a full day and 0.5 for a half day on a weekly off", () => {
        const cells = [
            c("P", { weeklyOffDay: true }),
            c("HA", { weeklyOffDay: true }),
            c("P"),
            c("WO", { weeklyOffDay: true }),
        ];
        const t = summariseCells(cells);
        expect(t.arrearsEarned).toBe(1.5);
        expect(t.wo).toBe(1); // only the offs, not the arrears
    });
});

describe("half-day leave then late", () => {
    const base = { inEmployment: true, isWeeklyOff: false, isFuture: false, onFullLeave: false, onHalfLeave: true, hasPunch: true, penalty: "NONE" as const, presumedPresent: false };
    it("arriving after 13:30 on a half-day leave pays only the approved half", () => {
        const cell = classifyDay({ ...base, lateOnHalfLeave: true });
        const t = summariseCells([cell]);
        expect(t.lv).toBe(0.5);
        expect(t.ab).toBe(0.5);
        expect(t.pr).toBe(0);
    });
    it("arriving on time for the other half pays the full day", () => {
        const t = summariseCells([classifyDay({ ...base })]);
        expect(t.lv).toBe(0.5);
        expect(t.pr).toBe(0.5);
        expect(t.ab).toBe(0);
    });
});

describe("arrears through the financial year", () => {
    it("carries unused arrears forward within the year and uses them later", () => {
        const m = runArrearsYear([
            { year: 2026, month: 4, earned: 2, absences: 0 },
            { year: 2026, month: 5, earned: 0, absences: 1.5 },
            { year: 2026, month: 6, earned: 1, absences: 3 },
        ]);
        expect(m[0].closing).toBe(2);
        expect(m[1].adjusted).toBe(1.5);
        expect(m[1].closing).toBe(0.5);
        expect(m[2].opening).toBe(0.5);
        expect(m[2].adjusted).toBe(1.5); // only 1.5 available, 1.5 days stay as loss of pay
        expect(m[2].closing).toBe(0);
    });

    it("never adjusts more than was lost, and manual credits count as arrears", () => {
        const m = runArrearsYear([{ year: 2026, month: 7, earned: 0, manualCredit: 9, absences: 2 }]);
        expect(m[0].earned).toBe(9);
        expect(m[0].adjusted).toBe(2);
        expect(m[0].closing).toBe(7);
    });

    it("knows the financial year", () => {
        expect(financialYearStart(2026, 3)).toBe(2025);
        expect(financialYearStart(2026, 4)).toBe(2026);
        expect(fyLabel(2026)).toBe("2026-27");
    });
});

describe("ESI is 0.75% of the gross actually earned", () => {
    const emp = { empNo: "EMP021", employeeName: "Shubham Manohar", designation: "x", department: "y" };
    const structure = { basic: 10000, hra: 5000, conveyance: 1600, medical: 1250, flexi: 2150, gross: 20000, pt: 200, pfEnabled: true, esiEmployee: 145.16, esiEmployer: 650 };
    it("October example: 28 paid days of 31", () => {
        const p = calculatePayslip(240000, 31, 3, emp, 10, 2026, { structure });
        expect(p.grossEarnings).toBe(18064);
        expect(p.esi).toBe(135.48);
    });
    it("no ESI when the structure has none", () => {
        const p = calculatePayslip(240000, 31, 0, emp, 10, 2026, { structure: { ...structure, esiEmployee: 0, esiEmployer: 0 } });
        expect(p.esi).toBe(0);
    });
    it("carries the arrear figures to the payslip", () => {
        const p = calculatePayslip(240000, 30, 0, emp, 10, 2026, {
            structure,
            dayBreakdown: { holiday: 1, weeklyOff: 3, leave: 0, worked: 26, arrearsEarned: 2, arrearsAdjusted: 1, arrearsBalance: 1 },
        });
        expect(p.workedDays).toBe(26);
        expect(p.weeklyOffDays).toBe(3);
        expect([p.arrearDays, p.arrearAdjusted, p.arrearBalance]).toEqual([2, 1, 1]);
    });
});

describe("half-day leave session", () => {
    it("exposes the second-half morning cut-off at 10:00", async () => {
        const core = await import("../../src/utils/attendanceRegisterCore");
        expect(core.SECOND_SESSION_CUTOFF).toBe(600);
        expect(core.SECOND_HALF_LATE_MINUTES).toBe(810);
    });
});
