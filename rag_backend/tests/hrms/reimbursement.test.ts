import { describe, it, expect, afterAll } from "vitest";
import { Role } from "@prisma/client";
import {
    submitReimbursement,
    decideReimbursement,
    listSeniorManagementApprovers,
    listMyReimbursements,
    listReimbursementsPendingForApprover,
    ReimbursementValidationError,
} from "../../src/services/reimbursement.service";
import { testPrisma, testEmpno, cleanupTestEmployees } from "../helpers/testDb";

async function makeEmployee(label = "RB") {
    const empno = testEmpno(label);
    return testPrisma.employee.create({ data: { EMPNO: empno, name: "Reimbursement Test", presentEmail: `${empno}@example.test`, status: "ACTIVE" } });
}

async function makeSeniorManager() {
    const empno = testEmpno("RBSM");
    const emp = await testPrisma.employee.create({ data: { EMPNO: empno, name: "Senior Manager Test", presentEmail: `${empno}@example.test`, status: "ACTIVE" } });
    await testPrisma.user.create({
        data: { email: `${empno.toLowerCase()}@example.test`, username: "Senior Manager Test", password_hash: "x", employee_id: empno, role: Role.SENIOR_MANAGER },
    });
    return emp;
}

describe("Reimbursements (F2)", () => {
    afterAll(async () => {
        await testPrisma.reimbursementFile.deleteMany({ where: { reimbursement: { employeeId: { startsWith: "TEST-" } } } });
        await testPrisma.reimbursement.deleteMany({ where: { employeeId: { startsWith: "TEST-" } } });
        await testPrisma.notification.deleteMany({ where: { recipientEmployeeId: { startsWith: "TEST-" } } });
        await testPrisma.user.deleteMany({ where: { email: { contains: "test-rbsm" } } });
        await cleanupTestEmployees("TEST-RB");
        await testPrisma.$disconnect();
    });

    it("lists senior-management users (role SENIOR_MANAGER/MANAGEMENT or is_ceo) as the approver pool", async () => {
        const sm = await makeSeniorManager();
        const pool = await listSeniorManagementApprovers();
        expect(pool.some((a) => a.empNo === sm.EMPNO)).toBe(true);
    });

    it("rejects a PROJECT bill-to without a projectId", async () => {
        const emp = await makeEmployee();
        const sm = await makeSeniorManager();
        await expect(
            submitReimbursement({
                employeeId: emp.EMPNO, submittedByRole: "JUNIOR", billTo: "PROJECT", expenseCategory: "OTHER",
                description: "Taxi fare", amount: 500, approverEmpno: sm.EMPNO, files: [],
            })
        ).rejects.toThrow(ReimbursementValidationError);
    });

    it("rejects choosing an approver outside the senior-management pool", async () => {
        const emp = await makeEmployee();
        const notSm = await makeEmployee();
        await expect(
            submitReimbursement({
                employeeId: emp.EMPNO, submittedByRole: "JUNIOR", billTo: "OFFICE", expenseCategory: "OTHER",
                description: "Stationery", amount: 200, approverEmpno: notSm.EMPNO, files: [],
            })
        ).rejects.toThrow(ReimbursementValidationError);
    });

    it("rejects choosing yourself as the approver", async () => {
        const sm = await makeSeniorManager();
        await expect(
            submitReimbursement({
                employeeId: sm.EMPNO, submittedByRole: "SENIOR_MANAGER", billTo: "OFFICE", expenseCategory: "OTHER",
                description: "Lunch", amount: 300, approverEmpno: sm.EMPNO, files: [],
            })
        ).rejects.toThrow(ReimbursementValidationError);
    });

    it("submitting signs the employee's side immediately and notifies the chosen approver", async () => {
        const emp = await makeEmployee();
        const sm = await makeSeniorManager();
        const reimbursement = await submitReimbursement({
            employeeId: emp.EMPNO, submittedByRole: "JUNIOR", billTo: "MISC", expenseCategory: "TRAVEL_CONVEYANCE",
            description: "Client visit cab fare", amount: 850, approverEmpno: sm.EMPNO,
            files: [{ name: "receipt.jpg", url: "reimbursements/receipt.jpg" }],
        });
        expect(reimbursement.employeeSignedAt).not.toBeNull();
        expect(reimbursement.approverSignedAt).toBeNull();
        expect(reimbursement.status).toBe("PENDING_APPROVAL");
        expect(reimbursement.files.length).toBe(1);

        const notification = await testPrisma.notification.findFirst({
            where: { recipientEmployeeId: sm.EMPNO, type: "reimbursement_pending", relatedEntityId: reimbursement.id },
        });
        expect(notification).not.toBeNull();

        const mine = await listMyReimbursements(emp.EMPNO);
        expect(mine.some((r) => r.id === reimbursement.id)).toBe(true);
        const pending = await listReimbursementsPendingForApprover(sm.EMPNO);
        expect(pending.some((r) => r.id === reimbursement.id)).toBe(true);
    });

    it("only the chosen approver may decide it", async () => {
        const emp = await makeEmployee();
        const sm = await makeSeniorManager();
        const someoneElse = await makeSeniorManager();
        const reimbursement = await submitReimbursement({
            employeeId: emp.EMPNO, submittedByRole: "JUNIOR", billTo: "OFFICE", expenseCategory: "OTHER",
            description: "Office supplies", amount: 400, approverEmpno: sm.EMPNO, files: [],
        });
        await expect(
            decideReimbursement({ reimbursementId: reimbursement.id, decidingEmpno: someoneElse.EMPNO, decision: "APPROVED" })
        ).rejects.toThrow(ReimbursementValidationError);
    });

    it("rejecting requires a remark", async () => {
        const emp = await makeEmployee();
        const sm = await makeSeniorManager();
        const reimbursement = await submitReimbursement({
            employeeId: emp.EMPNO, submittedByRole: "JUNIOR", billTo: "OFFICE", expenseCategory: "OTHER",
            description: "Office supplies", amount: 400, approverEmpno: sm.EMPNO, files: [],
        });
        await expect(
            decideReimbursement({ reimbursementId: reimbursement.id, decidingEmpno: sm.EMPNO, decision: "REJECTED" })
        ).rejects.toThrow(ReimbursementValidationError);
    });

    it("approving signs the approver's side, sets status, and notifies the employee", async () => {
        const emp = await makeEmployee();
        const sm = await makeSeniorManager();
        const reimbursement = await submitReimbursement({
            employeeId: emp.EMPNO, submittedByRole: "JUNIOR", billTo: "OFFICE", expenseCategory: "ACCOMMODATION_REFRESHMENT",
            description: "Hotel stay", amount: 3200, approverEmpno: sm.EMPNO, files: [],
        });
        const decided = await decideReimbursement({ reimbursementId: reimbursement.id, decidingEmpno: sm.EMPNO, decision: "APPROVED" });
        expect(decided.status).toBe("APPROVED");
        expect(decided.approverSignedAt).not.toBeNull();

        const notification = await testPrisma.notification.findFirst({
            where: { recipientEmployeeId: emp.EMPNO, type: "reimbursement_decided", relatedEntityId: reimbursement.id },
        });
        expect(notification).not.toBeNull();

        // Already-decided requests can't be decided again.
        await expect(
            decideReimbursement({ reimbursementId: reimbursement.id, decidingEmpno: sm.EMPNO, decision: "APPROVED" })
        ).rejects.toThrow(ReimbursementValidationError);
    });
});
