import { describe, it, expect } from "vitest";
import { classifyDay, summariseCells, DayFacts } from "../../src/utils/attendanceRegisterCore";
import { computePf, overtimeHoursForDay, overtimeHourlyRate } from "../../src/utils/payrollRules";

const base: DayFacts = {
    inEmployment: true, isWeeklyOff: false, holidayName: null, isFuture: false,
    onFullLeave: false, onHalfLeave: false, hasPunch: true, penalty: "NONE", presumedPresent: false,
};

describe("classifyDay", () => {
    it("weekly off beats everything, holiday beats absence", () => {
        expect(classifyDay({ ...base, isWeeklyOff: true, holidayName: "X", hasPunch: false }).code).toBe("WO");
        expect(classifyDay({ ...base, holidayName: "Independence Day", hasPunch: false }).code).toBe("PH");
    });
    it("no punch on a working day is absent unless leave or off-site", () => {
        expect(classifyDay({ ...base, hasPunch: false }).code).toBe("A");
        expect(classifyDay({ ...base, hasPunch: false, onFullLeave: true }).code).toBe("LV");
        expect(classifyDay({ ...base, hasPunch: false, presumedPresent: true }).code).toBe("P");
    });
    it("penalties become half or full absence", () => {
        expect(classifyDay({ ...base, penalty: "HALF_DAY" }).code).toBe("HA");
        expect(classifyDay({ ...base, penalty: "FULL_DAY" }).code).toBe("A");
    });
    it("blank before joining and in the future", () => {
        expect(classifyDay({ ...base, inEmployment: false }).code).toBe("");
        expect(classifyDay({ ...base, isFuture: true, hasPunch: false }).code).toBe("");
    });
});

describe("summariseCells (matches the HR sheet)", () => {
    const cells = (spec: string) =>
        spec.split(" ").map((c) => (c === "HAL" ? { code: "HA" as const, halfLeave: true } : { code: c as any }));

    it("Tushar row: 19 P, 3 HA, 4 A, 4 WO, 1 PH -> PR 20.5, AB 5.5, TD 25.5 (+5.5 arrears = 31)", () => {
        const spec = [...Array(19).fill("P"), ...Array(3).fill("HA"), ...Array(4).fill("A"), ...Array(4).fill("WO"), "PH"].join(" ");
        const t = summariseCells(cells(spec), 0);
        expect(t).toMatchObject({ ha: 3, pr: 20.5, ab: 5.5, wo: 4, ph: 1, lv: 0, td: 25.5 });
        expect(summariseCells(cells(spec), 5.5).td).toBe(31);
    });
    it("half-day leave covers the missing half", () => {
        const t = summariseCells(cells("P P HAL WO"));
        expect(t).toMatchObject({ pr: 2.5, ab: 0, lv: 0.5, wo: 1, td: 4 });
    });
    it("without arrears, TD equals days in employment minus AB", () => {
        const t = summariseCells(cells("P P A HA WO PH LV"));
        expect(t.td).toBe(7 - t.ab);
    });
});

describe("PF", () => {
    it("caps at 1800 above 15000 and takes 12% below", () => {
        expect(computePf(40000)).toBe(1800);
        expect(computePf(15001)).toBe(1800);
        expect(computePf(15000)).toBe(1800);
        expect(computePf(10000)).toBe(1200);
        expect(computePf(0)).toBe(0);
    });
    it("cap is configurable", () => {
        expect(computePf(40000, { wageCeilingMonthly: 15000, capMonthly: 3000, rate: 0.12 })).toBe(3000);
    });
});

describe("overtime", () => {
    it("only flagged employees, only past their own threshold", () => {
        expect(overtimeHoursForDay({ eligible: true, thresholdHours: 12, hoursWorked: 14.5 })).toBe(2.5);
        expect(overtimeHoursForDay({ eligible: true, thresholdHours: 10, hoursWorked: 9 })).toBe(0);
        expect(overtimeHoursForDay({ eligible: false, thresholdHours: 12, hoursWorked: 15 })).toBe(0);
        expect(overtimeHoursForDay({ eligible: true, thresholdHours: null, hoursWorked: 15 })).toBe(0);
    });
    it("hourly rate matches the OT sheet (24000 over 31 days, 8h -> 96.77)", () => {
        expect(overtimeHourlyRate(24000, 31)).toBeCloseTo(96.774, 2);
    });
});
