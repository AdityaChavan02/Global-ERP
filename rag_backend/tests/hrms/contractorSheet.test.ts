import { describe, it, expect } from "vitest";
import { contractorPaidHoliday, diwaliAttendance, needsDiwaliAttendance } from "../../src/utils/contractorHolidays";
import { fixNightTimes, onePerDay } from "../../src/utils/dayRows";
import { countedOvertime, overtimeAfterHours, overtimeHoursForDay } from "../../src/utils/payrollRules";
import { summariseCells } from "../../src/utils/attendanceRegisterCore";

// Diwali 2026: Sunday 8 to Wednesday 11 November.
const diwali = ["2026-11-08", "2026-11-09", "2026-11-10", "2026-11-11"];
const paid = (key: string, thursday: boolean, name: string | null) => contractorPaidHoliday(key, thursday, name, diwali);

describe("contractor paid holidays", () => {
    it("pays Republic Day, Independence Day and Diwali", () => {
        expect(paid("2026-01-26", false, "Republic Day")).toBe("Republic Day");
        expect(paid("2026-08-15", false, "Independence Day")).toBe("Independence Day");
        expect(paid("2026-11-09", false, "Diwali - Padwa")).toBe("Diwali - Padwa");
    });
    it("does not pay other company holidays", () => {
        expect(paid("2026-05-01", false, "Maharashtra Day / Labour Day")).toBeNull();
        expect(paid("2026-10-20", false, "Dussehra (Vijayadashami)")).toBeNull();
    });
    it("pays the Thursday next to or inside the Diwali break, and no other Thursday", () => {
        expect(paid("2026-11-12", true, null)).toMatch(/Diwali/);
        expect(paid("2026-11-05", true, null)).toBeNull();
        expect(paid("2026-11-19", true, null)).toBeNull();
        expect(contractorPaidHoliday("2027-10-28", true, null, ["2027-10-29", "2027-11-01"])).toMatch(/Diwali/);
        expect(contractorPaidHoliday("2026-11-12", true, null, ["2026-11-10", "2026-11-14"])).toMatch(/Diwali/);
    });
    it("counts an unworked contractor Thursday neither as paid nor as lost", () => {
        const t = summariseCells([{ code: "P" }, { code: "WO", noPay: true }, { code: "PH" }]);
        expect(t).toMatchObject({ wo: 0, ab: 0, offLoss: 0, ph: 1, td: 2 });
    });
});

describe("night shift and corrected days", () => {
    const d = (s: string) => new Date(`${s}+05:30`);
    it("never gives negative time", () => {
        const r = fixNightTimes({ punchIn: d("2026-11-16T19:59:00"), punchOut: d("2026-11-16T08:00:00"), hoursWorked: -11.98 });
        expect(r.punchOut).toEqual(d("2026-11-17T08:00:00"));
        expect(r.hoursWorked).toBeCloseTo(12.02, 1);
    });
    it("keeps one row a day, the India-midnight row first", () => {
        const rows = onePerDay([
            { employeeId: "A", date: new Date("2026-11-23T00:00:00Z"), punchIn: d("2026-11-23T07:55:00"), punchOut: d("2026-11-23T13:00:00"), hoursWorked: 5.08 },
            { employeeId: "A", date: d("2026-11-23T00:00:00"), punchIn: d("2026-11-23T07:55:00"), punchOut: null, hoursWorked: null },
        ]);
        expect(rows).toHaveLength(1);
        expect(rows[0].punchOut).toEqual(d("2026-11-23T13:00:00"));
        expect(rows[0].hoursWorked).toBeCloseTo(5.08, 1);
    });
});

describe("overtime only when more than half an hour", () => {
    const at = (t: string) => new Date(`2026-11-05T${t}:00+05:30`);
    const after = (out: string) => overtimeAfterHours({ eligible: true, thresholdHours: 8, shiftStart: at("08:00"), shiftEnd: at("20:00"), punchOut: at(out) });
    it("ignores 20 and 30 minutes and counts all of 40", () => {
        expect(after("20:20")).toBe(0);
        expect(after("20:30")).toBe(0);
        expect(after("20:40")).toBeCloseTo(40 / 60);
        expect(overtimeHoursForDay({ eligible: true, thresholdHours: 8, hoursWorked: 8 + 20 / 60 })).toBe(0);
        expect(countedOvertime(31 / 60)).toBeCloseTo(31 / 60);
    });
    it("follows the policy minimum", () => {
        expect(countedOvertime(20 / 60, 15)).toBeCloseTo(20 / 60);
    });
});

describe("Diwali pay needs attendance, and a worked holiday pays twice", () => {
    const working = Array.from({ length: 22 }, (_, i) => `d${i}`);
    it("needs half of the working days", () => {
        expect(diwaliAttendance(working, new Set(working.slice(0, 11))).eligible).toBe(true);
        expect(diwaliAttendance(working, new Set(working.slice(0, 10))).eligible).toBe(false);
        expect(diwaliAttendance([], new Set()).eligible).toBe(false);
    });
    it("applies to Diwali days only", () => {
        expect(needsDiwaliAttendance("2026-11-09", "Diwali - Padwa")).toBe(true);
        expect(needsDiwaliAttendance("2026-11-12", "Diwali break (Thursday)")).toBe(true);
        expect(needsDiwaliAttendance("2026-08-15", "Independence Day")).toBe(false);
    });
    it("counts a worked holiday as two paid days and an unpaid holiday as none", () => {
        const t = summariseCells([{ code: "PH", holidayWorked: true }, { code: "PH", noPay: true }, { code: "PH" }]);
        expect(t).toMatchObject({ pr: 1, ph: 2, ab: 0, td: 3 });
    });
});
