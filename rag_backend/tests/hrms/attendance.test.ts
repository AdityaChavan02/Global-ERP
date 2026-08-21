import { describe, it, expect, afterAll } from "vitest";
import { punchIn, punchOut, AttendanceValidationError, listAttendance, getAttendanceSummary } from "../../src/services/attendance.service";
import { testPrisma, testEmpno, cleanupTestEmployees } from "../helpers/testDb";

async function makeEmployee() {
    const empno = testEmpno("ATT");
    return testPrisma.employee.create({ data: { EMPNO: empno, name: "Attendance Test", presentEmail: `${empno}@example.test`, status: "ACTIVE" } });
}

// Policy defaults (rag_backend/src/services/policyConfig.service.ts):
// shift 09:30-18:30, grace 15 min, min daily hours 9, first 3 red days/month
// free, day4 -> HALF_DAY, day5 -> FULL_DAY, day6+ -> HALF_DAY.
function onDay(day: number, hh: number, mm: number): Date {
    return new Date(2026, 8, day, hh, mm, 0, 0); // September 2026, a month untouched by other tests
}

describe("Attendance (HRMS spec 5.9-5.11)", () => {
    afterAll(async () => {
        await testPrisma.attendanceRecord.deleteMany({ where: { employeeId: { startsWith: "TEST-" } } });
        await cleanupTestEmployees("TEST-ATT");
        await testPrisma.$disconnect();
    });

    it("punching in within the grace period is not late", async () => {
        const emp = await makeEmployee();
        const record = await punchIn(emp.EMPNO, onDay(1, 9, 40)); // 10 min after 09:30, within 15 min grace
        expect(record.isLate).toBe(false);
    });

    it("punching in after the grace period is late", async () => {
        const emp = await makeEmployee();
        const record = await punchIn(emp.EMPNO, onDay(2, 9, 50)); // 20 min after 09:30, past 15 min grace
        expect(record.isLate).toBe(true);
    });

    it("rejects a second punch-in on the same day", async () => {
        const emp = await makeEmployee();
        await punchIn(emp.EMPNO, onDay(3, 9, 30));
        await expect(punchIn(emp.EMPNO, onDay(3, 10, 0))).rejects.toThrow(AttendanceValidationError);
    });

    it("rejects punch-out before punch-in", async () => {
        const emp = await makeEmployee();
        await expect(punchOut(emp.EMPNO, onDay(4, 18, 0))).rejects.toThrow(AttendanceValidationError);
    });

    it("working fewer than min_daily_hours marks the day short-hours and red, even if on time", async () => {
        const emp = await makeEmployee();
        await punchIn(emp.EMPNO, onDay(5, 9, 30)); // on time
        const record = await punchOut(emp.EMPNO, onDay(5, 17, 0)); // 7.5 hours, under the 9-hour minimum
        expect(record.isLate).toBe(false);
        expect(record.isShortHours).toBe(true);
        expect(record.isRedDay).toBe(true);
    });

    it("working the full shift on time is a green day with no penalty", async () => {
        const emp = await makeEmployee();
        await punchIn(emp.EMPNO, onDay(6, 9, 30));
        const record = await punchOut(emp.EMPNO, onDay(6, 18, 30)); // exactly 9 hours
        expect(record.isRedDay).toBe(false);
        expect(record.penalty).toBe("NONE");
    });

    it("escalates penalties correctly across red day 1 through 6 in the same month", async () => {
        const emp = await makeEmployee();
        const penalties: string[] = [];
        // Six consecutive late, short-hours days -> six red days.
        for (let day = 7; day <= 12; day++) {
            await punchIn(emp.EMPNO, onDay(day, 10, 0)); // late
            const record = await punchOut(emp.EMPNO, onDay(day, 17, 0)); // short hours too
            expect(record.isRedDay).toBe(true);
            penalties.push(record.penalty);
        }
        // Days 1-3 free, day 4 -> HALF_DAY, day 5 -> FULL_DAY, day 6 -> HALF_DAY (day6_plus repeats).
        expect(penalties).toEqual(["NONE", "NONE", "NONE", "HALF_DAY", "FULL_DAY", "HALF_DAY"]);
    });

    it("listAttendance and getAttendanceSummary reflect recorded days for the month", async () => {
        const emp = await makeEmployee();
        await punchIn(emp.EMPNO, onDay(15, 9, 30));
        await punchOut(emp.EMPNO, onDay(15, 18, 30));
        await punchIn(emp.EMPNO, onDay(16, 10, 0));
        await punchOut(emp.EMPNO, onDay(16, 17, 0));

        const records = await listAttendance(emp.EMPNO, "2026-09");
        expect(records.length).toBe(2);

        const summary = await getAttendanceSummary(emp.EMPNO, "2026-09");
        expect(summary.totalDaysRecorded).toBe(2);
        expect(summary.redDays).toBe(1);
    });
});
