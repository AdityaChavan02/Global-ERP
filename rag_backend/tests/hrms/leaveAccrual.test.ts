import { describe, it, expect, afterAll } from "vitest";
import { LeaveType, EmploymentType, Gender } from "@prisma/client";
import { accrueMonthlyForEmployee, runMonthlyAccrualForAllEmployees, catchUpAccrualForEmployee } from "../../src/services/leaveAccrual.service";
import { testPrisma, testEmpno, cleanupTestEmployees } from "../helpers/testDb";

async function makeEmployee(overrides: Partial<{ dateOfJoining: Date; employmentType: EmploymentType; probationEndDate: Date; gender: Gender }> = {}) {
    const empno = testEmpno("ACCR");
    return testPrisma.employee.create({
        data: {
            EMPNO: empno,
            name: "Accrual Test",
            presentEmail: `${empno}@example.test`,
            dateOfJoining: overrides.dateOfJoining ?? new Date(2026, 0, 1),
            employmentType: overrides.employmentType ?? EmploymentType.PERMANENT,
            probationEndDate: overrides.probationEndDate,
            gender: overrides.gender,
            status: "ACTIVE",
        },
    });
}

describe("Leave accrual mechanics (HRMS spec 5.7)", () => {
    afterAll(async () => {
        await testPrisma.leaveAccrualLog.deleteMany({});
        await testPrisma.leaveBalance.deleteMany({});
        await cleanupTestEmployees();
        await testPrisma.$disconnect();
    });

    it("a full-month employee earns exactly 1 casual leave; sick and earned leave no longer accrue", async () => {
        const emp = await makeEmployee({ dateOfJoining: new Date(2025, 0, 1) }); // joined well before this test month
        await accrueMonthlyForEmployee(emp, 2026, 7); // August 2026 (monthIndex0 = 7)

        const balances = await testPrisma.leaveBalance.findMany({ where: { employeeId: emp.EMPNO } });
        const cl = balances.find((b) => b.leaveType === "CL");
        const sl = balances.find((b) => b.leaveType === "SL");
        const el = balances.find((b) => b.leaveType === "EL");
        expect(cl?.accrued).toBe(1);
        expect(sl).toBeUndefined();
        expect(el).toBeUndefined();
    });

    it("a mid-month joiner gets correctly pro-rated first-month accrual", async () => {
        // August 2026 has 31 days; joining on the 20th means 12 days worked (20..31 inclusive).
        const dateOfJoining = new Date(2026, 7, 20);
        const emp = await makeEmployee({ dateOfJoining });
        await accrueMonthlyForEmployee(emp, 2026, 7);

        // The service rounds the day-fraction to 2dp before multiplying by
        // the monthly rate (documented, consistent rounding — spec 5.7:
        // "round consistently... applied the same way everywhere"), so the
        // expectation must go through the same two-step rounding, not the
        // raw unrounded fraction.
        const roundedFraction = Math.round((12 / 31) * 100) / 100;
        const expected = Math.round(1 * roundedFraction * 100) / 100;
        const cl = await testPrisma.leaveBalance.findUnique({ where: { employeeId_leaveType: { employeeId: emp.EMPNO, leaveType: "CL" } } });
        expect(cl?.accrued).toBe(expected);
    });

    it("does not accrue anything for a month before the employee joined", async () => {
        const emp = await makeEmployee({ dateOfJoining: new Date(2026, 8, 1) }); // joins September
        await accrueMonthlyForEmployee(emp, 2026, 7); // August — before joining
        const balances = await testPrisma.leaveBalance.findMany({ where: { employeeId: emp.EMPNO } });
        expect(balances.length).toBe(0);
    });

    it("a probationary employee earns the same 1 casual leave a month (no separate probation pool)", async () => {
        const emp = await makeEmployee({
            dateOfJoining: new Date(2025, 0, 1),
            employmentType: EmploymentType.PROBATION,
            probationEndDate: new Date(2026, 11, 31),
        });
        await accrueMonthlyForEmployee(emp, 2026, 7);

        const probation = await testPrisma.leaveBalance.findUnique({ where: { employeeId_leaveType: { employeeId: emp.EMPNO, leaveType: "PROBATION" } } });
        expect(probation).toBeNull();

        const cl = await testPrisma.leaveBalance.findUnique({ where: { employeeId_leaveType: { employeeId: emp.EMPNO, leaveType: "CL" } } });
        expect(cl?.accrued).toBe(1);
    });

    it("running the same month's accrual twice does not double-credit (idempotent)", async () => {
        const emp = await makeEmployee({ dateOfJoining: new Date(2025, 0, 1) });
        await accrueMonthlyForEmployee(emp, 2026, 7);
        await accrueMonthlyForEmployee(emp, 2026, 7); // retry

        const cl = await testPrisma.leaveBalance.findUnique({ where: { employeeId_leaveType: { employeeId: emp.EMPNO, leaveType: "CL" } } });
        expect(cl?.accrued).toBe(1);

        const logs = await testPrisma.leaveAccrualLog.findMany({ where: { employeeId: emp.EMPNO, leaveType: "CL" } });
        expect(logs.length).toBe(1);
    });

    it("credits Female PMS Leave only for female employees, and it does not carry forward month to month", async () => {
        const female = await makeEmployee({ dateOfJoining: new Date(2025, 0, 1), gender: Gender.FEMALE });
        const male = await makeEmployee({ dateOfJoining: new Date(2025, 0, 1), gender: Gender.MALE });

        await accrueMonthlyForEmployee(female, 2026, 6); // July: accrue 1, don't use it
        await accrueMonthlyForEmployee(female, 2026, 7); // August: should reset unused, then credit 1 again

        const femalePms = await testPrisma.leaveBalance.findUnique({ where: { employeeId_leaveType: { employeeId: female.EMPNO, leaveType: "PMS" } } });
        expect(femalePms?.accrued).toBe(1); // not 2 — July's unused day did not carry forward

        await accrueMonthlyForEmployee(male, 2026, 7);
        const malePms = await testPrisma.leaveBalance.findUnique({ where: { employeeId_leaveType: { employeeId: male.EMPNO, leaveType: "PMS" } } });
        expect(malePms).toBeNull();
    });

    it("runMonthlyAccrualForAllEmployees processes every active employee", async () => {
        const a = await makeEmployee({ dateOfJoining: new Date(2025, 0, 1) });
        const b = await makeEmployee({ dateOfJoining: new Date(2025, 0, 1) });
        const result = await runMonthlyAccrualForAllEmployees(2026, 7);
        expect(result.processed).toBeGreaterThanOrEqual(2);

        const aBalance = await testPrisma.leaveBalance.findUnique({ where: { employeeId_leaveType: { employeeId: a.EMPNO, leaveType: "CL" } } });
        const bBalance = await testPrisma.leaveBalance.findUnique({ where: { employeeId_leaveType: { employeeId: b.EMPNO, leaveType: "CL" } } });
        expect(aBalance?.accrued).toBe(1);
        expect(bBalance?.accrued).toBe(1);
    });

    it("catch-up credits one casual leave for every month since January, and is safe to repeat", async () => {
        const emp = await makeEmployee({ dateOfJoining: new Date(2024, 5, 1) });
        const asOfMarch = new Date(2026, 2, 15);
        await catchUpAccrualForEmployee(emp, asOfMarch);
        await catchUpAccrualForEmployee(emp, asOfMarch);

        const cl = await testPrisma.leaveBalance.findUnique({ where: { employeeId_leaveType: { employeeId: emp.EMPNO, leaveType: "CL" } } });
        expect(cl?.accrued).toBe(3); // January, February, March - not double-counted
    });

    it("catch-up for a mid-year joiner starts from the joining month, pro-rated", async () => {
        const emp = await makeEmployee({ dateOfJoining: new Date(2026, 1, 15) }); // 15 Feb: 14 of 28 days
        await catchUpAccrualForEmployee(emp, new Date(2026, 3, 10)); // as of April

        const cl = await testPrisma.leaveBalance.findUnique({ where: { employeeId_leaveType: { employeeId: emp.EMPNO, leaveType: "CL" } } });
        expect(cl?.accrued).toBe(2.5); // Feb 0.5 + March 1 + April 1
    });
});
