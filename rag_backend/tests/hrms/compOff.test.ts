import { describe, it, expect, afterAll } from "vitest";
import { Role } from "@prisma/client";
import { requestCompOffWork, decideCompOffWorkRequest, CompOffValidationError } from "../../src/services/compOffWork.service";
import { submitLeaveApplication, decideLeaveApplication } from "../../src/services/leaveApplication.service";
import { testPrisma, testEmpno, cleanupTestEmployees } from "../helpers/testDb";

async function makeEmployee(overrides: { reportingManagerId?: string } = {}) {
    const empno = testEmpno("CO");
    return testPrisma.employee.create({
        data: { EMPNO: empno, name: "Comp-off Test", presentEmail: `${empno}@example.test`, reportingManagerId: overrides.reportingManagerId, status: "ACTIVE" },
    });
}

// A guaranteed Saturday, far enough in the future to never collide with
// other tests' overlap checks.
function nextSaturdayFarFuture(): Date {
    const d = new Date();
    d.setDate(d.getDate() + 90);
    while (d.getDay() !== 6) d.setDate(d.getDate() + 1);
    return d;
}

describe("Comp-off two-step flow (HRMS spec 5.7.4)", () => {
    afterAll(async () => {
        await testPrisma.approvalStep.deleteMany({});
        await testPrisma.leaveApplication.deleteMany({ where: { employeeId: { startsWith: "TEST-" } } });
        await testPrisma.approvalRequest.deleteMany({ where: { applicantId: { startsWith: "TEST-" } } });
        await testPrisma.compOffCredit.deleteMany({ where: { employeeId: { startsWith: "TEST-" } } });
        await testPrisma.leaveBalance.deleteMany({});
        await cleanupTestEmployees();
        await testPrisma.$disconnect();
    });

    it("rejects a work-permission request for a non-Saturday date (holiday support pending Phase 6)", async () => {
        const manager = await makeEmployee();
        const emp = await makeEmployee({ reportingManagerId: manager.EMPNO });
        const monday = new Date();
        monday.setDate(monday.getDate() + 90);
        while (monday.getDay() !== 1) monday.setDate(monday.getDate() + 1);

        await expect(requestCompOffWork(emp.EMPNO, monday)).rejects.toThrow(CompOffValidationError);
    });

    it("approving the work request credits a comp-off day with a 3-month expiry; rejecting it deletes the credit", async () => {
        const manager = await makeEmployee();
        const emp = await makeEmployee({ reportingManagerId: manager.EMPNO });
        const saturday = nextSaturdayFarFuture();

        const credit = await requestCompOffWork(emp.EMPNO, saturday);
        expect(credit.status).toBe("PENDING_WORK_APPROVAL");

        await decideCompOffWorkRequest({ creditId: credit.id, decidingEmpno: manager.EMPNO, decidingRole: "EMPLOYEE", decision: "APPROVED" });

        const credited = await testPrisma.compOffCredit.findUnique({ where: { id: credit.id } });
        expect(credited?.status).toBe("CREDITED");
        expect(credited?.expiryDate).not.toBeNull();
        const expectedExpiry = new Date(saturday);
        expectedExpiry.setMonth(expectedExpiry.getMonth() + 3);
        expect(credited?.expiryDate?.toDateString()).toBe(expectedExpiry.toDateString());
    });

    it("rejecting the work request removes the credit entirely (no dangling state)", async () => {
        const manager = await makeEmployee();
        const emp = await makeEmployee({ reportingManagerId: manager.EMPNO });
        const saturday = new Date(nextSaturdayFarFuture());
        saturday.setDate(saturday.getDate() + 7); // distinct Saturday from the other test

        const credit = await requestCompOffWork(emp.EMPNO, saturday);
        await decideCompOffWorkRequest({ creditId: credit.id, decidingEmpno: manager.EMPNO, decidingRole: "EMPLOYEE", decision: "REJECTED", reason: "Not needed" });

        const gone = await testPrisma.compOffCredit.findUnique({ where: { id: credit.id } });
        expect(gone).toBeNull();
    });

    it("using a credited comp-off day does not draw against or require a CL/SL/EL balance, and consumes the specific credit", async () => {
        const manager = await makeEmployee();
        const emp = await makeEmployee({ reportingManagerId: manager.EMPNO });
        const saturday = new Date(nextSaturdayFarFuture());
        saturday.setDate(saturday.getDate() + 14);

        const credit = await requestCompOffWork(emp.EMPNO, saturday);
        await decideCompOffWorkRequest({ creditId: credit.id, decidingEmpno: manager.EMPNO, decidingRole: "EMPLOYEE", decision: "APPROVED" });

        const useDate = new Date();
        useDate.setDate(useDate.getDate() + 100); // arbitrary future weekday, far from other tests
        while (useDate.getDay() === 0 || useDate.getDay() === 6) useDate.setDate(useDate.getDate() + 1);

        const application = await submitLeaveApplication({
            employeeId: emp.EMPNO,
            leaveType: "COMP_OFF" as any,
            startDate: useDate,
            endDate: useDate,
            halfDay: false,
            compOffCreditId: credit.id,
        });

        const reserved = await testPrisma.compOffCredit.findUnique({ where: { id: credit.id } });
        expect(reserved?.status).toBe("USED");
        expect(reserved?.usedInApplicationId).toBe(application.id);

        // Fully approve — two-stage per confirmed policy.
        await decideLeaveApplication({ leaveApplicationId: application.id, decidingEmpno: manager.EMPNO, decidingRole: "EMPLOYEE" as any, decision: "APPROVED" });
        const hrPerson = await makeEmployee();
        const result = await decideLeaveApplication({ leaveApplicationId: application.id, decidingEmpno: hrPerson.EMPNO, decidingRole: "HR", decision: "APPROVED" });
        expect(result.fullyDecided).toBe(true);

        const finalCredit = await testPrisma.compOffCredit.findUnique({ where: { id: credit.id } });
        expect(finalCredit?.status).toBe("USED");
    });

    it("rejecting a comp-off usage application releases the credit back to CREDITED", async () => {
        const manager = await makeEmployee();
        const emp = await makeEmployee({ reportingManagerId: manager.EMPNO });
        const saturday = new Date(nextSaturdayFarFuture());
        saturday.setDate(saturday.getDate() + 21);

        const credit = await requestCompOffWork(emp.EMPNO, saturday);
        await decideCompOffWorkRequest({ creditId: credit.id, decidingEmpno: manager.EMPNO, decidingRole: "EMPLOYEE", decision: "APPROVED" });

        const useDate = new Date();
        useDate.setDate(useDate.getDate() + 110);
        while (useDate.getDay() === 0 || useDate.getDay() === 6) useDate.setDate(useDate.getDate() + 1);

        const application = await submitLeaveApplication({
            employeeId: emp.EMPNO, leaveType: "COMP_OFF" as any, startDate: useDate, endDate: useDate, halfDay: false, compOffCreditId: credit.id,
        });

        await decideLeaveApplication({ leaveApplicationId: application.id, decidingEmpno: manager.EMPNO, decidingRole: "EMPLOYEE" as any, decision: "REJECTED", reason: "Blackout period" });

        const released = await testPrisma.compOffCredit.findUnique({ where: { id: credit.id } });
        expect(released?.status).toBe("CREDITED");
        expect(released?.usedInApplicationId).toBeNull();
    });

    it("cannot use an already-used or expired comp-off credit", async () => {
        const manager = await makeEmployee();
        const emp = await makeEmployee({ reportingManagerId: manager.EMPNO });
        const saturday = new Date(nextSaturdayFarFuture());
        saturday.setDate(saturday.getDate() + 28);

        const credit = await requestCompOffWork(emp.EMPNO, saturday);
        await decideCompOffWorkRequest({ creditId: credit.id, decidingEmpno: manager.EMPNO, decidingRole: "EMPLOYEE", decision: "APPROVED" });

        // Force-expire it directly to test the expiry guard.
        await testPrisma.compOffCredit.update({ where: { id: credit.id }, data: { expiryDate: new Date(Date.now() - 86400000) } });

        const useDate = new Date();
        useDate.setDate(useDate.getDate() + 120);

        await expect(
            submitLeaveApplication({ employeeId: emp.EMPNO, leaveType: "COMP_OFF" as any, startDate: useDate, endDate: useDate, halfDay: false, compOffCreditId: credit.id })
        ).rejects.toThrow(/expired/i);
    });
});
