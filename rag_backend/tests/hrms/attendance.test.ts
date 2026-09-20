import { describe, it, expect, afterAll } from "vitest";
import { punchIn, punchOut, AttendanceValidationError, listAttendance, getAttendanceSummary, getComplianceDetail } from "../../src/services/attendance.service";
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
        await testPrisma.leaveApplication.deleteMany({ where: { employeeId: { startsWith: "TEST-" } } });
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

    // F5 compliance score: 100 - 2*lateDays - 5*absentDays (policy defaults),
    // clamped to 0-100. Uses August 2026 (a month fully in the past relative
    // to any real run of this suite) so effectiveEnd == the whole month
    // regardless of when the tests actually execute.
    describe("F5 compliance score (getComplianceDetail)", () => {
        it("scores a week correctly: on-time + late count present, an approved leave day is excused, an unrecorded day is absent", async () => {
            const emp = await makeEmployee();
            // Mon 3, Tue 4: on time. Wed 5: late. Thu 6: covered by an
            // approved leave application (excused, not absent). Fri 7: no
            // record at all (genuine absence).
            await punchIn(emp.EMPNO, new Date(2026, 7, 3, 9, 30));
            await punchOut(emp.EMPNO, new Date(2026, 7, 3, 18, 30));
            await punchIn(emp.EMPNO, new Date(2026, 7, 4, 9, 30));
            await punchOut(emp.EMPNO, new Date(2026, 7, 4, 18, 30));
            await punchIn(emp.EMPNO, new Date(2026, 7, 5, 10, 0)); // late
            await punchOut(emp.EMPNO, new Date(2026, 7, 5, 19, 0));
            await testPrisma.leaveApplication.create({
                data: {
                    employeeId: emp.EMPNO,
                    leaveType: "CL",
                    startDate: new Date(2026, 7, 6),
                    endDate: new Date(2026, 7, 6),
                    halfDay: false,
                    status: "APPROVED",
                },
            });

            const detail = await getComplianceDetail(emp.EMPNO, "2026-08");

            expect(detail.heatStrip.find((h) => h.date === "2026-08-01")?.status).toBe("WEEKEND");
            expect(detail.heatStrip.find((h) => h.date === "2026-08-03")?.status).toBe("PRESENT");
            expect(detail.heatStrip.find((h) => h.date === "2026-08-05")?.status).toBe("LATE");
            expect(detail.heatStrip.find((h) => h.date === "2026-08-06")?.status).toBe("ON_LEAVE");
            expect(detail.heatStrip.find((h) => h.date === "2026-08-07")?.status).toBe("ABSENT");

            // August 2026 has 21 weekdays; 3 present (Aug 3/4/5), 1 excused
            // by leave (Aug 6), so the other 17 weekdays are absent.
            expect(detail.presentDays).toBe(3);
            expect(detail.lateDays).toBe(1);
            expect(detail.absentDays).toBe(17);
            expect(detail.complianceScore).toBe(Math.max(0, 100 - 1 * 2 - 17 * 5));
            expect(detail.barCounts).toEqual({ present: 3, late: 1, absent: 17 });
            expect(detail.trend.length).toBe(6);
            expect(detail.trend[detail.trend.length - 1]).toEqual({ month: "2026-08", score: detail.complianceScore });
        });

        it("clamps the score at 0 rather than going negative", async () => {
            const emp = await makeEmployee();
            // No records and no leave at all in August 2026 -> every one of
            // its 21 weekdays is absent -> 21*5 = 105 penalty, past 100.
            const detail = await getComplianceDetail(emp.EMPNO, "2026-08");
            expect(detail.absentDays).toBe(21);
            expect(detail.complianceScore).toBe(0);
        });
    });
});
