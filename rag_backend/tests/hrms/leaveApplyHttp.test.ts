import { describe, it, expect, afterAll } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { CompOffCreditStatus } from "@prisma/client";
import app from "../../src/app";
import { testPrisma, testEmpno, cleanupTestEmployees } from "../helpers/testDb";

const JWT_SECRET = process.env.JWT_SECRET || "your_very_secret_key_123";

/**
 * HTTP-level test for POST /api/leave/apply. Every other leave/comp-off test
 * in this suite calls submitLeaveApplication (the service) directly, which
 * is exactly why a real bug shipped undetected: the controller's request-body
 * destructuring never included compOffCreditId, so it was silently dropped
 * before ever reaching the service — every COMP_OFF leave application via the
 * actual API failed with "compOffCreditId is required", found while manually
 * verifying the new frontend screens. This test goes through the real HTTP
 * route (supertest against the actual app), not the service function, so it
 * actually exercises the controller's request parsing.
 */
describe("POST /api/leave/apply (HTTP-level, exercises controller request parsing)", () => {
    afterAll(async () => {
        await testPrisma.leaveApplication.deleteMany({ where: { employeeId: { startsWith: "TEST-" } } });
        await testPrisma.compOffCredit.deleteMany({ where: { employeeId: { startsWith: "TEST-" } } });
        await testPrisma.approvalStep.deleteMany({});
        await testPrisma.approvalRequest.deleteMany({ where: { applicantId: { startsWith: "TEST-" } } });
        await cleanupTestEmployees("TEST-APPLYHTTP");
        await testPrisma.$disconnect();
    });

    it("submits a COMP_OFF leave application successfully when compOffCreditId is sent in the request body", async () => {
        const empno = testEmpno("APPLYHTTP");
        await testPrisma.employee.create({ data: { EMPNO: empno, name: "Apply HTTP Test", presentEmail: `${empno}@example.test`, status: "ACTIVE" } });
        const credit = await testPrisma.compOffCredit.create({
            data: { employeeId: empno, earnedDate: new Date("2026-07-04"), status: CompOffCreditStatus.CREDITED, expiryDate: new Date("2026-12-31") },
        });

        const token = jwt.sign({ id: 999010, email: `${empno}@example.test`, employee_id: empno, department_id: null, role: "EMPLOYEE" }, JWT_SECRET, { expiresIn: "15m" });

        const res = await request(app)
            .post("/api/leave/apply")
            .set("Cookie", [`access_token=${token}`])
            .send({ leaveType: "COMP_OFF", startDate: "2026-11-02", endDate: "2026-11-02", halfDay: false, compOffCreditId: credit.id });

        expect(res.status).toBe(201);
        expect(res.body.success).toBe(true);
        expect(res.body.data.compOffCreditId).toBe(credit.id);

        const updatedCredit = await testPrisma.compOffCredit.findUnique({ where: { id: credit.id } });
        expect(updatedCredit?.status).toBe(CompOffCreditStatus.USED);
    });
});
