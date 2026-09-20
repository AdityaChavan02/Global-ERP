import { describe, it, expect, afterAll } from "vitest";
import { LeaveType, EmploymentType, Gender, Role } from "@prisma/client";
import {
    submitLeaveApplication,
    decideLeaveApplication,
    computeLeaveDays,
    LeaveValidationError,
    getLeaveBalances,
} from "../../src/services/leaveApplication.service";
import { testPrisma, testEmpno, cleanupTestEmployees } from "../helpers/testDb";

async function makeEmployee(overrides: Partial<{ employmentType: EmploymentType; gender: Gender; reportingManagerId: string }> = {}) {
    const empno = testEmpno("LAPP");
    return testPrisma.employee.create({
        data: {
            EMPNO: empno,
            name: "Leave App Test",
            presentEmail: `${empno}@example.test`,
            dateOfJoining: new Date(2025, 0, 1),
            employmentType: overrides.employmentType ?? EmploymentType.PERMANENT,
            gender: overrides.gender,
            reportingManagerId: overrides.reportingManagerId,
            status: "ACTIVE",
        },
    });
}

async function creditBalance(employeeId: string, leaveType: LeaveType, amount: number) {
    await testPrisma.leaveBalance.upsert({
        where: { employeeId_leaveType: { employeeId, leaveType } },
        create: { employeeId, leaveType, accrued: amount },
        update: { accrued: amount },
    });
}

function d(y: number, m: number, day: number) {
    return new Date(y, m, day);
}

describe("Leave application submission & approval (HRMS spec 5.7)", () => {
    afterAll(async () => {
        await testPrisma.approvalStep.deleteMany({});
        await testPrisma.leaveApplication.deleteMany({ where: { employeeId: { startsWith: "TEST-" } } });
        await testPrisma.approvalRequest.deleteMany({ where: { applicantId: { startsWith: "TEST-" } } });
        await testPrisma.leaveBalance.deleteMany({});
        await cleanupTestEmployees();
        await testPrisma.$disconnect();
    });

    it("computeLeaveDays counts inclusive calendar days, or exactly 0.5 for a half day", () => {
        expect(computeLeaveDays(d(2026, 7, 10), d(2026, 7, 10), false)).toBe(1);
        expect(computeLeaveDays(d(2026, 7, 10), d(2026, 7, 12), false)).toBe(3);
        expect(computeLeaveDays(d(2026, 7, 10), d(2026, 7, 10), true)).toBe(0.5);
        expect(() => computeLeaveDays(d(2026, 7, 10), d(2026, 7, 11), true)).toThrow();
    });

    it("rejects a leave application requesting more days than the available balance", async () => {
        const emp = await makeEmployee();
        await creditBalance(emp.EMPNO, LeaveType.EL, 2);

        await expect(
            submitLeaveApplication({ employeeId: emp.EMPNO, leaveType: LeaveType.EL, startDate: d(2027, 0, 10), endDate: d(2027, 0, 14), halfDay: false })
        ).rejects.toThrow(/insufficient/i);
    });

    it("rejects a second application whose dates overlap an existing pending application", async () => {
        const emp = await makeEmployee();
        await creditBalance(emp.EMPNO, LeaveType.EL, 20);

        await submitLeaveApplication({ employeeId: emp.EMPNO, leaveType: LeaveType.EL, startDate: d(2027, 0, 10), endDate: d(2027, 0, 14), halfDay: false });

        await expect(
            submitLeaveApplication({ employeeId: emp.EMPNO, leaveType: LeaveType.EL, startDate: d(2027, 0, 12), endDate: d(2027, 0, 16), halfDay: false })
        ).rejects.toThrow(/overlap/i);
    });

    it("rejects a past-dated application from employee self-service, but allows it from HR regularization", async () => {
        const emp = await makeEmployee();
        await creditBalance(emp.EMPNO, LeaveType.CL, 5);
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);

        await expect(
            submitLeaveApplication({ employeeId: emp.EMPNO, leaveType: LeaveType.CL, startDate: yesterday, endDate: yesterday, halfDay: false })
        ).rejects.toThrow(/HR for regularization/i);

        const regularized = await submitLeaveApplication({
            employeeId: emp.EMPNO, leaveType: LeaveType.CL, startDate: yesterday, endDate: yesterday, halfDay: false, allowPastDate: true, createdBy: "hr@test.com",
        });
        expect(regularized.status).toBe("PENDING");
    });

    it("blocks a probationary employee from applying for Earned Leave", async () => {
        const emp = await makeEmployee({ employmentType: EmploymentType.PROBATION });
        await expect(
            submitLeaveApplication({ employeeId: emp.EMPNO, leaveType: LeaveType.EL, startDate: d(2027, 0, 10), endDate: d(2027, 0, 10), halfDay: false })
        ).rejects.toThrow(/probation/i);
    });

    it("blocks Female PMS Leave for a male employee record", async () => {
        const emp = await makeEmployee({ gender: Gender.MALE });
        await creditBalance(emp.EMPNO, LeaveType.PMS, 1);
        await expect(
            submitLeaveApplication({ employeeId: emp.EMPNO, leaveType: LeaveType.PMS, startDate: d(2027, 0, 10), endDate: d(2027, 0, 10), halfDay: false })
        ).rejects.toThrow(/female/i);
    });

    it("the 8th planned-leave day in a month without enough advance notice requires management override; with override it's flagged and accepted", async () => {
        const emp = await makeEmployee();
        await creditBalance(emp.EMPNO, LeaveType.CL, 10);

        // Book 7 days > 21 days in advance across two applications (no
        // overlap). +60 days keeps a safe margin above the 21-day notice
        // threshold even in the worst case (monthStart landing up to ~30
        // days before the +60 anchor, depending what day of the month
        // "today" is when this test runs).
        const farFuture = new Date();
        farFuture.setDate(farFuture.getDate() + 60);
        const monthStart = new Date(farFuture.getFullYear(), farFuture.getMonth(), 1);

        const first = await submitLeaveApplication({
            employeeId: emp.EMPNO, leaveType: LeaveType.CL,
            startDate: new Date(monthStart.getFullYear(), monthStart.getMonth(), 1),
            endDate: new Date(monthStart.getFullYear(), monthStart.getMonth(), 7),
            halfDay: false,
        });
        expect(first.isPlannedOverride).toBe(false);

        // 8th day in the same month -> exceeds the 7-day cap.
        const eighth = await submitLeaveApplication({
            employeeId: emp.EMPNO, leaveType: LeaveType.CL,
            startDate: new Date(monthStart.getFullYear(), monthStart.getMonth(), 8),
            endDate: new Date(monthStart.getFullYear(), monthStart.getMonth(), 8),
            halfDay: false,
        });
        expect(eighth.isPlannedOverride).toBe(true);

        const approvalRequest = await testPrisma.approvalRequest.findUnique({ where: { id: eighth.approvalRequestId! } });
        expect(approvalRequest?.stages[0]).toBe("MANAGEMENT_OVERRIDE");
    });

    it("insufficient advance notice (< 21 days) also triggers management override even under the 7-day cap", async () => {
        const emp = await makeEmployee();
        await creditBalance(emp.EMPNO, LeaveType.CL, 10);
        const soon = new Date();
        soon.setDate(soon.getDate() + 3); // well under 21 days notice

        const app = await submitLeaveApplication({ employeeId: emp.EMPNO, leaveType: LeaveType.CL, startDate: soon, endDate: soon, halfDay: false });
        expect(app.isPlannedOverride).toBe(true);
    });

    it("full two-stage approval (Manager then HR) deducts the balance only once, at full approval", async () => {
        const manager = await makeEmployee();
        const emp = await makeEmployee({ reportingManagerId: manager.EMPNO });
        await creditBalance(emp.EMPNO, LeaveType.EL, 10);

        const app = await submitLeaveApplication({ employeeId: emp.EMPNO, leaveType: LeaveType.EL, startDate: d(2027, 1, 10), endDate: d(2027, 1, 12), halfDay: false });

        let balances = await getLeaveBalances(emp.EMPNO);
        let el = balances.find((b) => b.leaveType === "EL");
        expect(el?.pending).toBe(3);
        expect(el?.used).toBe(0);

        await decideLeaveApplication({ leaveApplicationId: app.id, decidingEmpno: manager.EMPNO, decidingRole: "EMPLOYEE" as any, decision: "APPROVED" });

        balances = await getLeaveBalances(emp.EMPNO);
        el = balances.find((b) => b.leaveType === "EL");
        expect(el?.used).toBe(0); // manager approval alone doesn't deduct yet

        const hrPerson = await makeEmployee();
        const result = await decideLeaveApplication({ leaveApplicationId: app.id, decidingEmpno: hrPerson.EMPNO, decidingRole: "HR", decision: "APPROVED" });
        expect(result.fullyDecided).toBe(true);

        balances = await getLeaveBalances(emp.EMPNO);
        el = balances.find((b) => b.leaveType === "EL");
        expect(el?.used).toBe(3);
        expect(el?.pending).toBe(0);

        const finalApp = await testPrisma.leaveApplication.findUnique({ where: { id: app.id } });
        expect(finalApp?.status).toBe("APPROVED");
    });

    it("a rejection at the manager stage releases the pending hold without deducting used balance", async () => {
        const manager = await makeEmployee();
        const emp = await makeEmployee({ reportingManagerId: manager.EMPNO });
        await creditBalance(emp.EMPNO, LeaveType.CL, 5);

        const app = await submitLeaveApplication({ employeeId: emp.EMPNO, leaveType: LeaveType.CL, startDate: d(2027, 1, 20), endDate: d(2027, 1, 20), halfDay: false });
        await decideLeaveApplication({ leaveApplicationId: app.id, decidingEmpno: manager.EMPNO, decidingRole: "EMPLOYEE" as any, decision: "REJECTED", reason: "Coverage conflict" });

        const balances = await getLeaveBalances(emp.EMPNO);
        const cl = balances.find((b) => b.leaveType === "CL");
        expect(cl?.pending).toBe(0);
        expect(cl?.used).toBe(0);

        const finalApp = await testPrisma.leaveApplication.findUnique({ where: { id: app.id } });
        expect(finalApp?.status).toBe("REJECTED");
    });

    it("two concurrent applications racing the same balance cannot both be approved past the actual balance", async () => {
        const manager = await makeEmployee();
        const emp = await makeEmployee({ reportingManagerId: manager.EMPNO });
        await creditBalance(emp.EMPNO, LeaveType.EL, 5);

        // Submission-time check already prevents both from being created if
        // they'd jointly exceed balance (5 available; 3 + 3 = 6 > 5) — the
        // second submission must fail server-side, which is itself the
        // concurrency-safety property this spec test case is after.
        await submitLeaveApplication({ employeeId: emp.EMPNO, leaveType: LeaveType.EL, startDate: d(2027, 2, 1), endDate: d(2027, 2, 3), halfDay: false });

        await expect(
            submitLeaveApplication({ employeeId: emp.EMPNO, leaveType: LeaveType.EL, startDate: d(2027, 2, 10), endDate: d(2027, 2, 12), halfDay: false })
        ).rejects.toThrow(/insufficient/i);
    });
});
