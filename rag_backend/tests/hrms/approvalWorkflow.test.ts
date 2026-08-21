import { describe, it, expect, afterAll } from "vitest";
import { ApprovalEntityType, ApprovalStage, ApprovalStatus, Role } from "@prisma/client";
import {
    createApprovalRequest,
    decideApprovalStep,
    getApprovalRequestWithSteps,
    SelfApprovalError,
    NotAuthorizedApproverError,
} from "../../src/services/approvalWorkflow.service";
import { testPrisma, testEmpno, cleanupTestEmployees } from "../helpers/testDb";

async function makeEmployee(overrides: { reportingManagerId?: string } = {}) {
    const empno = testEmpno("APR");
    return testPrisma.employee.create({
        data: { EMPNO: empno, name: "Approval Test", presentEmail: `${empno}@example.test`, reportingManagerId: overrides.reportingManagerId },
    });
}

describe("Approval Workflow Engine (HRMS spec Section 7)", () => {
    afterAll(async () => {
        await testPrisma.approvalStep.deleteMany({});
        await testPrisma.approvalRequest.deleteMany({ where: { applicantId: { startsWith: "TEST-" } } });
        await cleanupTestEmployees();
        await testPrisma.$disconnect();
    });

    it("a two-stage (MANAGER then HR) request only becomes APPROVED after both stages approve", async () => {
        const manager = await makeEmployee();
        const applicant = await makeEmployee({ reportingManagerId: manager.EMPNO });

        const req = await createApprovalRequest({
            entityType: ApprovalEntityType.LEAVE_APPLICATION,
            entityId: "leave-1",
            applicantId: applicant.EMPNO,
            stages: [ApprovalStage.MANAGER, ApprovalStage.HR],
        });
        expect(req.status).toBe(ApprovalStatus.PENDING);

        const managerDecision = await decideApprovalStep({
            approvalRequestId: req.id,
            decidingEmpno: manager.EMPNO,
            decidingRole: Role.EMPLOYEE,
            decision: "APPROVED",
        });
        expect(managerDecision.fullyDecided).toBe(false);

        const midway = await testPrisma.approvalRequest.findUnique({ where: { id: req.id } });
        expect(midway?.status).toBe(ApprovalStatus.PENDING);
        expect(midway?.currentStageIndex).toBe(1);

        const hrPerson = await makeEmployee();
        let fullyApprovedCalled = false;
        const hrDecision = await decideApprovalStep({
            approvalRequestId: req.id,
            decidingEmpno: hrPerson.EMPNO,
            decidingRole: Role.HR,
            decision: "APPROVED",
            onFullyApproved: async () => {
                fullyApprovedCalled = true;
            },
        });
        expect(hrDecision.fullyDecided).toBe(true);
        expect(fullyApprovedCalled).toBe(true);

        const final = await testPrisma.approvalRequest.findUnique({ where: { id: req.id } });
        expect(final?.status).toBe(ApprovalStatus.APPROVED);
    });

    it("rejection at any stage immediately ends the request without advancing", async () => {
        const manager = await makeEmployee();
        const applicant = await makeEmployee({ reportingManagerId: manager.EMPNO });

        const req = await createApprovalRequest({
            entityType: ApprovalEntityType.LEAVE_APPLICATION,
            entityId: "leave-2",
            applicantId: applicant.EMPNO,
            stages: [ApprovalStage.MANAGER, ApprovalStage.HR],
        });

        await decideApprovalStep({
            approvalRequestId: req.id,
            decidingEmpno: manager.EMPNO,
            decidingRole: Role.EMPLOYEE,
            decision: "REJECTED",
            reason: "Team is short-staffed that week",
        });

        const final = await testPrisma.approvalRequest.findUnique({ where: { id: req.id }, include: { steps: true } });
        expect(final?.status).toBe(ApprovalStatus.REJECTED);
        expect(final?.steps.length).toBe(1); // no HR step was ever created

        // Further decisions on an already-decided request must fail.
        const hrPerson = await makeEmployee();
        await expect(
            decideApprovalStep({ approvalRequestId: req.id, decidingEmpno: hrPerson.EMPNO, decidingRole: Role.HR, decision: "APPROVED" })
        ).rejects.toThrow(/already been decided/i);
    });

    it("rejects self-approval even if the applicant is somehow flagged as their own manager", async () => {
        const applicant = await makeEmployee();
        await testPrisma.employee.update({ where: { EMPNO: applicant.EMPNO }, data: { reportingManagerId: applicant.EMPNO } });

        const req = await createApprovalRequest({
            entityType: ApprovalEntityType.REIMBURSEMENT,
            entityId: "reimb-1",
            applicantId: applicant.EMPNO,
            stages: [ApprovalStage.MANAGER],
        });

        await expect(
            decideApprovalStep({ approvalRequestId: req.id, decidingEmpno: applicant.EMPNO, decidingRole: Role.EMPLOYEE, decision: "APPROVED" })
        ).rejects.toThrow(SelfApprovalError);
    });

    it("rejects a decision from someone who is not the current resolved approver", async () => {
        const manager = await makeEmployee();
        const applicant = await makeEmployee({ reportingManagerId: manager.EMPNO });
        const stranger = await makeEmployee();

        const req = await createApprovalRequest({
            entityType: ApprovalEntityType.LEAVE_APPLICATION,
            entityId: "leave-3",
            applicantId: applicant.EMPNO,
            stages: [ApprovalStage.MANAGER, ApprovalStage.HR],
        });

        await expect(
            decideApprovalStep({ approvalRequestId: req.id, decidingEmpno: stranger.EMPNO, decidingRole: Role.EMPLOYEE, decision: "APPROVED" })
        ).rejects.toThrow(NotAuthorizedApproverError);
    });

    it("resolves the manager stage to the applicant's CURRENT manager, not who it was at application time", async () => {
        const oldManager = await makeEmployee();
        const newManager = await makeEmployee();
        const applicant = await makeEmployee({ reportingManagerId: oldManager.EMPNO });

        const req = await createApprovalRequest({
            entityType: ApprovalEntityType.LEAVE_APPLICATION,
            entityId: "leave-4",
            applicantId: applicant.EMPNO,
            stages: [ApprovalStage.MANAGER],
        });

        // Manager changes after the application was submitted but before it's decided.
        await testPrisma.employee.update({ where: { EMPNO: applicant.EMPNO }, data: { reportingManagerId: newManager.EMPNO } });

        // The old manager is no longer authorized...
        await expect(
            decideApprovalStep({ approvalRequestId: req.id, decidingEmpno: oldManager.EMPNO, decidingRole: Role.EMPLOYEE, decision: "APPROVED" })
        ).rejects.toThrow(NotAuthorizedApproverError);

        // ...but the new manager is, and the decision snapshots them as the approver.
        const decision = await decideApprovalStep({
            approvalRequestId: req.id,
            decidingEmpno: newManager.EMPNO,
            decidingRole: Role.EMPLOYEE,
            decision: "APPROVED",
        });
        expect(decision.fullyDecided).toBe(true);

        const withSteps = await getApprovalRequestWithSteps(req.id);
        expect(withSteps?.steps[0].approverEmployeeId).toBe(newManager.EMPNO);
    });

    it("HR/Admin can act on a MANAGER stage as an override authority", async () => {
        const manager = await makeEmployee();
        const applicant = await makeEmployee({ reportingManagerId: manager.EMPNO });
        const hrPerson = await makeEmployee();

        const req = await createApprovalRequest({
            entityType: ApprovalEntityType.LEAVE_APPLICATION,
            entityId: "leave-5",
            applicantId: applicant.EMPNO,
            stages: [ApprovalStage.MANAGER],
        });

        const decision = await decideApprovalStep({
            approvalRequestId: req.id,
            decidingEmpno: hrPerson.EMPNO,
            decidingRole: Role.HR,
            decision: "APPROVED",
        });
        expect(decision.fullyDecided).toBe(true);
    });
});
