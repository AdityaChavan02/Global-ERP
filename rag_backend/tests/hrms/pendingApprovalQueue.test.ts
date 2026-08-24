import { describe, it, expect, afterAll } from "vitest";
import { ApprovalEntityType, ApprovalStage, LeaveType, LeaveApplicationStatus, CompOffCreditStatus, Role } from "@prisma/client";
import { createApprovalRequest, listPendingApprovalItemsForApprover } from "../../src/services/approvalWorkflow.service";
import { testPrisma, testEmpno, cleanupTestEmployees } from "../helpers/testDb";

async function makeEmployee(overrides: { reportingManagerId?: string } = {}) {
    const empno = testEmpno("PAQ");
    return testPrisma.employee.create({
        data: { EMPNO: empno, name: `Queue Test ${empno}`, presentEmail: `${empno}@example.test`, reportingManagerId: overrides.reportingManagerId },
    });
}

describe("Unified pending approval queue (HRMS spec Section 7 / 5.7.6)", () => {
    afterAll(async () => {
        await testPrisma.leaveApplication.deleteMany({ where: { employeeId: { startsWith: "TEST-" } } });
        await testPrisma.compOffCredit.deleteMany({ where: { employeeId: { startsWith: "TEST-" } } });
        await testPrisma.approvalStep.deleteMany({});
        await testPrisma.approvalRequest.deleteMany({ where: { applicantId: { startsWith: "TEST-" } } });
        await cleanupTestEmployees("TEST-PAQ");
        await testPrisma.$disconnect();
    });

    it("surfaces both a pending leave application and a pending comp-off work request for the same manager", async () => {
        const manager = await makeEmployee();
        const leaveApplicant = await makeEmployee({ reportingManagerId: manager.EMPNO });
        const compOffApplicant = await makeEmployee({ reportingManagerId: manager.EMPNO });

        const leaveApprovalRequest = await createApprovalRequest({
            entityType: ApprovalEntityType.LEAVE_APPLICATION,
            entityId: "placeholder",
            applicantId: leaveApplicant.EMPNO,
            stages: [ApprovalStage.MANAGER],
        });
        const leaveApp = await testPrisma.leaveApplication.create({
            data: {
                employeeId: leaveApplicant.EMPNO,
                leaveType: LeaveType.CL,
                startDate: new Date("2026-09-01"),
                endDate: new Date("2026-09-01"),
                status: LeaveApplicationStatus.PENDING,
                approvalRequestId: leaveApprovalRequest.id,
            },
        });

        const compOffApprovalRequest = await createApprovalRequest({
            entityType: ApprovalEntityType.COMP_OFF_WORK_REQUEST,
            entityId: "placeholder",
            applicantId: compOffApplicant.EMPNO,
            stages: [ApprovalStage.MANAGER],
        });
        const compOffCredit = await testPrisma.compOffCredit.create({
            data: {
                employeeId: compOffApplicant.EMPNO,
                earnedDate: new Date("2026-09-05"),
                status: CompOffCreditStatus.PENDING_WORK_APPROVAL,
                workApprovalRequestId: compOffApprovalRequest.id,
            },
        });

        const items = await listPendingApprovalItemsForApprover(manager.EMPNO, Role.EMPLOYEE);
        expect(items).toHaveLength(2);

        const leaveItem = items.find((i) => i.entityType === ApprovalEntityType.LEAVE_APPLICATION);
        const compOffItem = items.find((i) => i.entityType === ApprovalEntityType.COMP_OFF_WORK_REQUEST);

        expect(leaveItem).toBeDefined();
        expect(leaveItem && "leaveApplication" in leaveItem ? leaveItem.leaveApplication.id : undefined).toBe(leaveApp.id);
        expect(leaveItem?.applicantName).toBe(leaveApplicant.name);

        expect(compOffItem).toBeDefined();
        expect(compOffItem && "compOffCredit" in compOffItem ? compOffItem.compOffCredit.id : undefined).toBe(compOffCredit.id);
        expect(compOffItem?.applicantName).toBe(compOffApplicant.name);
    });

    it("returns nothing for someone who is not the resolved approver of any pending request", async () => {
        const manager = await makeEmployee();
        const applicant = await makeEmployee({ reportingManagerId: manager.EMPNO });
        const stranger = await makeEmployee();

        const approvalRequest = await createApprovalRequest({
            entityType: ApprovalEntityType.LEAVE_APPLICATION,
            entityId: "placeholder",
            applicantId: applicant.EMPNO,
            stages: [ApprovalStage.MANAGER],
        });
        await testPrisma.leaveApplication.create({
            data: {
                employeeId: applicant.EMPNO,
                leaveType: LeaveType.SL,
                startDate: new Date("2026-09-10"),
                endDate: new Date("2026-09-10"),
                status: LeaveApplicationStatus.PENDING,
                approvalRequestId: approvalRequest.id,
            },
        });

        const items = await listPendingApprovalItemsForApprover(stranger.EMPNO, Role.EMPLOYEE);
        expect(items).toHaveLength(0);
    });
});
