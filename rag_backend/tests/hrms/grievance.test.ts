import { describe, it, expect, afterAll } from "vitest";
import { Role } from "@prisma/client";
import {
    submitGrievance,
    listMyGrievances,
    listAllGrievances,
    listGrievancesAssignedToMe,
    assignGrievance,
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

    it("assigning an OPEN issue moves it to ASSIGNED and notifies the assignee", async () => {
        const emp = await makeEmployee();
        const assignee = await makeEmployee();
        const grievance = await submitGrievance({ employeeId: emp.EMPNO, subject: "Broken chair", description: "Armrest snapped." });

        const assigned = await assignGrievance({ grievanceId: grievance.id, assigneeEmpno: assignee.EMPNO });
        expect(assigned.status).toBe("ASSIGNED");
        expect(assigned.assigneeEmpno).toBe(assignee.EMPNO);

        const notification = await testPrisma.notification.findFirst({ where: { recipientEmployeeId: assignee.EMPNO, type: "grievance_assigned", relatedEntityId: grievance.id } });
        expect(notification).not.toBeNull();

        const mine = await listGrievancesAssignedToMe(assignee.EMPNO);
        expect(mine.some((g) => g.id === grievance.id)).toBe(true);
    });

    it("rejects assigning an already-resolved or closed issue", async () => {
        const emp = await makeEmployee();
        const assignee = await makeEmployee();
        const grievance = await submitGrievance({ employeeId: emp.EMPNO, subject: "Done deal", description: "Already fixed." });
        await updateGrievanceStatus({ grievanceId: grievance.id, status: "CLOSED", resolution: "Fixed." });

        await expect(assignGrievance({ grievanceId: grievance.id, assigneeEmpno: assignee.EMPNO })).rejects.toThrow(GrievanceValidationError);
    });

    it("the assignee can move ASSIGNED -> IN_PROGRESS -> RESOLVED but not CLOSE it", async () => {
        const emp = await makeEmployee();
        const assignee = await makeEmployee();
        const grievance = await submitGrievance({ employeeId: emp.EMPNO, subject: "Leaky faucet", description: "Kitchen tap drips." });
        await assignGrievance({ grievanceId: grievance.id, assigneeEmpno: assignee.EMPNO });

        const inProgress = await updateGrievanceStatus({ grievanceId: grievance.id, status: "IN_PROGRESS", actingAsAssigneeEmpno: assignee.EMPNO });
        expect(inProgress.status).toBe("IN_PROGRESS");

        const resolved = await updateGrievanceStatus({ grievanceId: grievance.id, status: "RESOLVED", resolution: "Replaced the washer.", actingAsAssigneeEmpno: assignee.EMPNO });
        expect(resolved.status).toBe("RESOLVED");

        await expect(
            updateGrievanceStatus({ grievanceId: grievance.id, status: "CLOSED", actingAsAssigneeEmpno: assignee.EMPNO })
        ).rejects.toThrow(/only mark an issue In Progress or Resolved/i);
    });

    it("rejects a non-assignee acting on someone else's assigned issue", async () => {
        const emp = await makeEmployee();
        const assignee = await makeEmployee();
        const stranger = await makeEmployee();
        const grievance = await submitGrievance({ employeeId: emp.EMPNO, subject: "Slow wifi", description: "Conference room B." });
        await assignGrievance({ grievanceId: grievance.id, assigneeEmpno: assignee.EMPNO });

        await expect(
            updateGrievanceStatus({ grievanceId: grievance.id, status: "IN_PROGRESS", actingAsAssigneeEmpno: stranger.EMPNO })
        ).rejects.toThrow(/not the assignee/i);
    });
});
