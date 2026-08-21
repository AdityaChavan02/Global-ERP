import { describe, it, expect, afterAll } from "vitest";
import { Role } from "@prisma/client";
import { registerStatutoryDataCheckJob } from "../../src/jobs/statutoryDataCheck.job";
import { runAllDailyJobsOnce } from "../../src/services/scheduler";
import { testPrisma, testEmpno, cleanupTestEmployees } from "../helpers/testDb";
import { PolicyConfigService } from "../../src/services/policyConfig.service";

describe("Missing statutory data check job (HRMS spec 5.6)", () => {
    afterAll(async () => {
        await testPrisma.notification.deleteMany({ where: { recipientEmployeeId: { startsWith: "TEST-" } } });
        await testPrisma.user.deleteMany({ where: { email: { startsWith: "hrjobtest" } } });
        await testPrisma.eSISubmission.deleteMany({ where: { candidateId: { startsWith: "cand-test-" } } });
        await testPrisma.ePFSubmission.deleteMany({ where: { candidateId: { startsWith: "cand-test-" } } });
        await testPrisma.nominationSubmission.deleteMany({ where: { candidateId: { startsWith: "cand-test-" } } });
        await cleanupTestEmployees();
        await testPrisma.$disconnect();
    });

    it("notifies HR about an employee past the grace period with missing EPF/Nomination, and doesn't duplicate on a second run", async () => {
        registerStatutoryDataCheckJob();

        const graceDays = await PolicyConfigService.get<number>("statutory.missing_data_grace_period_days");
        const oldJoinDate = new Date();
        oldJoinDate.setDate(oldJoinDate.getDate() - (graceDays + 5));

        const candidateId = `cand-test-${Date.now()}`;
        const hrEmpno = testEmpno("HRSTAFF");
        const targetEmpno = testEmpno("MISSING");

        await testPrisma.employee.create({
            data: { EMPNO: hrEmpno, name: "HR Staff", presentEmail: `${hrEmpno}@example.test` },
        });
        await testPrisma.user.create({
            data: {
                email: `hrjobtest_${Date.now()}@example.test`,
                username: "HR Staff",
                password_hash: "x",
                employee_id: hrEmpno,
                role: Role.HR,
            },
        });

        await testPrisma.employee.create({
            data: {
                EMPNO: targetEmpno,
                name: "Missing Docs Employee",
                presentEmail: `${targetEmpno}@example.test`,
                candidateId,
                dateOfJoining: oldJoinDate,
                status: "ACTIVE",
            },
        });

        await runAllDailyJobsOnce();

        const notifications = await testPrisma.notification.findMany({
            where: { recipientEmployeeId: hrEmpno, type: "statutory_data_missing" },
        });
        expect(notifications.length).toBe(1);
        expect(notifications[0].body).toMatch(/EPF/);
        expect(notifications[0].body).toMatch(/Nomination/);

        // Re-running the same day must not duplicate (dedupe key includes date + EMPNO).
        await runAllDailyJobsOnce();
        const afterSecondRun = await testPrisma.notification.findMany({
            where: { recipientEmployeeId: hrEmpno, type: "statutory_data_missing" },
        });
        expect(afterSecondRun.length).toBe(1);
    });

    it("does not notify once EPF and Nomination are both Approved", async () => {
        const graceDays = await PolicyConfigService.get<number>("statutory.missing_data_grace_period_days");
        const oldJoinDate = new Date();
        oldJoinDate.setDate(oldJoinDate.getDate() - (graceDays + 5));

        const candidateId = `cand-test-${Date.now()}-ok`;
        const hrEmpno = testEmpno("HRSTAFF2");
        const targetEmpno = testEmpno("COMPLETE");

        await testPrisma.employee.create({
            data: { EMPNO: hrEmpno, name: "HR Staff 2", presentEmail: `${hrEmpno}@example.test` },
        });
        await testPrisma.user.create({
            data: {
                email: `hrjobtest_${Date.now()}_2@example.test`,
                username: "HR Staff 2",
                password_hash: "x",
                employee_id: hrEmpno,
                role: Role.HR,
            },
        });

        await testPrisma.employee.create({
            data: {
                EMPNO: targetEmpno,
                name: "Complete Docs Employee",
                presentEmail: `${targetEmpno}@example.test`,
                candidateId,
                dateOfJoining: oldJoinDate,
                status: "ACTIVE",
            },
        });
        await testPrisma.ePFSubmission.create({
            data: { candidateId, name: "Complete Docs Employee", email: "x@example.test", formData: {}, status: "Approved" },
        });
        await testPrisma.nominationSubmission.create({
            data: { candidateId, name: "Complete Docs Employee", email: "x@example.test", formData: {}, status: "Approved" },
        });

        await runAllDailyJobsOnce();

        const notifications = await testPrisma.notification.findMany({
            where: { recipientEmployeeId: hrEmpno, type: "statutory_data_missing", relatedEntityId: targetEmpno },
        });
        expect(notifications.length).toBe(0);
    });
});
