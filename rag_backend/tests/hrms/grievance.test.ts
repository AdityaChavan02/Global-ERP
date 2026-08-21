import { describe, it, expect, afterAll } from "vitest";
import { Role } from "@prisma/client";
import {
    submitGrievance,
    listMyGrievances,
    listAllGrievances,
    updateGrievanceStatus,
    GrievanceValidationError,
} from "../../src/services/grievance.service";
import { PolicyConfigService } from "../../src/services/policyConfig.service";
import { testPrisma, testEmpno, cleanupTestEmployees } from "../helpers/testDb";

async function makeEmployee() {
    const empno = testEmpno("GRV");
    return testPrisma.employee.create({ data: { EMPNO: empno, name: "Grievance Test", presentEmail: `${empno}@example.test`, status: "ACTIVE" } });
}

async function makeHrUser() {
    const empno = testEmpno("GRVHR");
    const emp = await testPrisma.employee.create({ data: { EMPNO: empno, name: "HR Handler", presentEmail: `${empno}@example.test` } });
    await testPrisma.user.create({
        data: { email: `${empno.toLowerCase()}@example.test`, username: "HR Handler", password_hash: "x", employee_id: empno, role: Role.HR },
    });
    return emp;
}

describe("Grievance / Issue Management (HRMS spec 5.14 / 6.6)", () => {
    afterAll(async () => {
        await testPrisma.grievance.deleteMany({ where: { employeeId: { startsWith: "TEST-" } } });
        await testPrisma.notification.deleteMany({ where: { recipientEmployeeId: { startsWith: "TEST-" } } });
        await testPrisma.user.deleteMany({ where: { email: { contains: "test-grvhr" } } });
        await cleanupTestEmployees("TEST-GRV");
        await testPrisma.$disconnect();
    });

    it("submitting a grievance sets an SLA deadline from the policy default and notifies every HR/Admin user", async () => {
        const hr = await makeHrUser();
        const emp = await makeEmployee();
        const slaDays = await PolicyConfigService.get<number>("grievance.sla_days");

        const grievance = await submitGrievance({ employeeId: emp.EMPNO, subject: "Payroll discrepancy", description: "My last payslip is missing HRA." });

        expect(grievance.status).toBe("OPEN");
        const expectedDeadline = new Date();
        expectedDeadline.setDate(expectedDeadline.getDate() + slaDays);
        expect(Math.abs(grievance.slaDeadline.getTime() - expectedDeadline.getTime())).toBeLessThan(5000);

        const notifications = await testPrisma.notification.findMany({ where: { recipientEmployeeId: hr.EMPNO, type: "grievance_submitted" } });
        expect(notifications.length).toBe(1);
        expect(notifications[0].relatedEntityId).toBe(grievance.id);
    });

    it("rejects a grievance with an empty subject or description", async () => {
        const emp = await makeEmployee();
        await expect(submitGrievance({ employeeId: emp.EMPNO, subject: "  ", description: "x" })).rejects.toThrow(GrievanceValidationError);
        await expect(submitGrievance({ employeeId: emp.EMPNO, subject: "x", description: "  " })).rejects.toThrow(GrievanceValidationError);
    });

    it("listMyGrievances only returns the requesting employee's own issues", async () => {
        const emp = await makeEmployee();
        const other = await makeEmployee();
        await submitGrievance({ employeeId: emp.EMPNO, subject: "Issue A", description: "Details A" });
        await submitGrievance({ employeeId: other.EMPNO, subject: "Issue B", description: "Details B" });

        const mine = await listMyGrievances(emp.EMPNO);
        expect(mine).toHaveLength(1);
        expect(mine[0].subject).toBe("Issue A");
    });

    it("moves OPEN -> IN_PROGRESS -> RESOLVED, requires a resolution note, and notifies the employee", async () => {
        const emp = await makeEmployee();
        const grievance = await submitGrievance({ employeeId: emp.EMPNO, subject: "Desk AC broken", description: "It's been a week." });

        const inProgress = await updateGrievanceStatus({ grievanceId: grievance.id, status: "IN_PROGRESS" });
        expect(inProgress.status).toBe("IN_PROGRESS");
        expect(inProgress.resolvedAt).toBeNull();

        await expect(updateGrievanceStatus({ grievanceId: grievance.id, status: "RESOLVED" })).rejects.toThrow(/resolution note is required/i);

        const resolved = await updateGrievanceStatus({ grievanceId: grievance.id, status: "RESOLVED", resolution: "Facilities replaced the AC unit." });
        expect(resolved.status).toBe("RESOLVED");
        expect(resolved.resolvedAt).not.toBeNull();
        expect(resolved.resolution).toBe("Facilities replaced the AC unit.");

        const notifications = await testPrisma.notification.findMany({ where: { recipientEmployeeId: emp.EMPNO, type: "grievance_resolved" } });
        expect(notifications.length).toBe(1);
    });

    it("rejects an invalid status transition (CLOSED cannot move back to OPEN)", async () => {
        const emp = await makeEmployee();
        const grievance = await submitGrievance({ employeeId: emp.EMPNO, subject: "Test", description: "Test" });
        await updateGrievanceStatus({ grievanceId: grievance.id, status: "CLOSED", resolution: "Duplicate of another ticket." });

        await expect(updateGrievanceStatus({ grievanceId: grievance.id, status: "OPEN" })).rejects.toThrow(GrievanceValidationError);
    });

    it("listAllGrievances filters by status and includes the applicant's name", async () => {
        const emp = await makeEmployee();
        const g1 = await submitGrievance({ employeeId: emp.EMPNO, subject: "Open one", description: "Still open" });
        const g2 = await submitGrievance({ employeeId: emp.EMPNO, subject: "Closed one", description: "Already handled" });
        await updateGrievanceStatus({ grievanceId: g2.id, status: "CLOSED", resolution: "Handled." });

        const openOnly = await listAllGrievances("OPEN");
        expect(openOnly.some((g) => g.id === g1.id)).toBe(true);
        expect(openOnly.some((g) => g.id === g2.id)).toBe(false);
        expect((openOnly[0] as any).employee.name).toBe(emp.name);
    });
});
