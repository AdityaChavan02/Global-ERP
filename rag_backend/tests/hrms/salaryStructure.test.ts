import { describe, it, expect, afterAll } from "vitest";
import { Role } from "@prisma/client";
import { computeCtcBreakup, createSalaryStructure, getCurrentSalaryStructure, getSalaryStructureHistory } from "../../src/services/salaryStructure.service";
import { PolicyConfigService } from "../../src/services/policyConfig.service";
import { createSalaryStructureForEmployee, getSalaryStructureForEmployee } from "../../src/controllers/salaryStructureController";
import { testPrisma, testEmpno, cleanupTestEmployees } from "../helpers/testDb";
import { createMockReq, createMockRes } from "../helpers/mockExpress";

async function makeEmployee() {
    const empno = testEmpno("SAL");
    return testPrisma.employee.create({ data: { EMPNO: empno, name: "Salary Test", presentEmail: `${empno}@example.test` } });
}

describe("CTC Calculator & Salary Structure (HRMS spec 5.3)", () => {
    afterAll(async () => {
        await cleanupTestEmployees();
        await testPrisma.$disconnect();
    });

    describe("computeCtcBreakup", () => {
        it("components always sum exactly to CTC (no rounding drift)", async () => {
            // 400000 is close to the real floor given this org's formula
            // (Basic 50% of CTC + HRA 50% of Basic + 12%+12% PF + 4.81%
            // gratuity + ~36.6k flat components) — see the "too low" test
            // below for what happens under that floor.
            for (const ctc of [400000, 600000, 910000, 1234567, 2500000]) {
                const b = await computeCtcBreakup(ctc);
                const sum = b.basicAnnual + b.hraAnnual + b.conveyanceAnnual + b.medicalAnnual + b.flexiAnnual + b.pfEmployeeAnnual + b.pfEmployerAnnual + b.gratuityAnnual;
                expect(sum).toBe(ctc);
            }
        });

        it("rejects a non-positive or non-finite CTC", async () => {
            await expect(computeCtcBreakup(0)).rejects.toThrow();
            await expect(computeCtcBreakup(-100)).rejects.toThrow();
            await expect(computeCtcBreakup(NaN)).rejects.toThrow();
        });

        it("rejects a CTC too low to cover statutory minimum components", async () => {
            await expect(computeCtcBreakup(1)).rejects.toThrow(/too low/i);
        });

        it("ESI toggles on when gross monthly is at or below the statutory ceiling", async () => {
            // Under this org's actual formula (Basic = 50% of CTC), gross
            // scales at roughly 0.75x CTC minimum, which clears the real
            // 21,000/month ESI ceiling well before CTC reaches the floor
            // needed for a valid breakup — i.e. no real employee here is
            // ESI-eligible under current policy, which is itself a
            // legitimate outcome, not something to force. To actually
            // exercise the on/off comparison, raise the ceiling policy
            // value for this one test so a normal CTC clears it, then
            // restore the real default.
            const original = await PolicyConfigService.get<number>("statutory.esi_wage_ceiling_monthly");
            try {
                await PolicyConfigService.set("statutory.esi_wage_ceiling_monthly", 100000, {});
                const low = await computeCtcBreakup(600000);
                expect(low.esiApplicable).toBe(true);
                expect(low.esiEmployeeAnnual).toBeGreaterThan(0);
                expect(low.esiEmployerAnnual).toBeGreaterThan(0);
            } finally {
                await PolicyConfigService.set("statutory.esi_wage_ceiling_monthly", original, {});
            }
        });

        it("ESI turns off above the statutory ceiling", async () => {
            const high = await computeCtcBreakup(3000000);
            expect(high.esiApplicable).toBe(false);
            expect(high.esiEmployeeAnnual).toBe(0);
            expect(high.esiEmployerAnnual).toBe(0);
        });

        it("gross = basic + hra + conveyance + medical + flexi (PF/gratuity excluded from gross)", async () => {
            const b = await computeCtcBreakup(800000);
            expect(b.grossAnnual).toBe(b.basicAnnual + b.hraAnnual + b.conveyanceAnnual + b.medicalAnnual + b.flexiAnnual);
        });
    });

    describe("versioning", () => {
        it("a CTC revision closes the previous structure's effectiveTo and opens a new one with no gap", async () => {
            const emp = await makeEmployee();

            const first = await createSalaryStructure(emp.EMPNO, 600000, { actorLabel: "hr@test.com" });
            expect(first.effectiveTo).toBeNull();

            const second = await createSalaryStructure(emp.EMPNO, 750000, { actorLabel: "hr@test.com" }, "Annual appraisal increment");

            const firstReloaded = await testPrisma.salaryStructure.findUnique({ where: { id: first.id } });
            expect(firstReloaded?.effectiveTo).not.toBeNull();
            expect(firstReloaded!.effectiveTo!.getTime()).toBe(second.effectiveFrom.getTime());

            const current = await getCurrentSalaryStructure(emp.EMPNO);
            expect(current?.id).toBe(second.id);
            expect(current?.ctcAnnual).toBe(750000);

            const history = await getSalaryStructureHistory(emp.EMPNO);
            expect(history.length).toBe(2);
        });

        it("never mutates a past row's stored breakup figures on a later revision", async () => {
            const emp = await makeEmployee();
            const first = await createSalaryStructure(emp.EMPNO, 500000, { actorLabel: "hr@test.com" });
            await createSalaryStructure(emp.EMPNO, 900000, { actorLabel: "hr@test.com" }, "Promotion");

            const firstReloaded = await testPrisma.salaryStructure.findUnique({ where: { id: first.id } });
            expect(firstReloaded?.ctcAnnual).toBe(500000);
            expect(firstReloaded?.basicAnnual).toBe(first.basicAnnual);
        });

        it("records the revision reason and audit-logs the change", async () => {
            const emp = await makeEmployee();
            await createSalaryStructure(emp.EMPNO, 600000, { actorLabel: "hr@test.com" });
            const second = await createSalaryStructure(emp.EMPNO, 650000, { userId: 1, actorLabel: "hr@test.com" }, "Market correction");

            expect(second.revisionReason).toBe("Market correction");

            const auditRows = await testPrisma.auditLog.findMany({
                where: { moduleName: "HRMS.SalaryStructure", recordId: emp.EMPNO },
            });
            expect(auditRows.length).toBeGreaterThanOrEqual(2);
        });
    });

    describe("controller: reason requirement + read scoping", () => {
        it("requires a reason when revising an existing structure, not on first creation", async () => {
            const emp = await makeEmployee();

            const firstReq = createMockReq({
                user: { id: 1, email: "hr@test.com", role: Role.HR },
                params: { empNo: emp.EMPNO },
                body: { ctcAnnual: 600000 },
            });
            const firstRes = createMockRes();
            await createSalaryStructureForEmployee(firstReq, firstRes);
            expect(firstRes.statusCode).toBe(201);

            const secondReq = createMockReq({
                user: { id: 1, email: "hr@test.com", role: Role.HR },
                params: { empNo: emp.EMPNO },
                body: { ctcAnnual: 700000 }, // no reason
            });
            const secondRes = createMockRes();
            await createSalaryStructureForEmployee(secondReq, secondRes);
            expect(secondRes.statusCode).toBe(400);
            expect(secondRes.body.message).toMatch(/reason/i);

            const withReasonReq = createMockReq({
                user: { id: 1, email: "hr@test.com", role: Role.HR },
                params: { empNo: emp.EMPNO },
                body: { ctcAnnual: 700000, reason: "Increment" },
            });
            const withReasonRes = createMockRes();
            await createSalaryStructureForEmployee(withReasonReq, withReasonRes);
            expect(withReasonRes.statusCode).toBe(201);
        });

        it("returns the current structure by default and full history when requested", async () => {
            const emp = await makeEmployee();
            await createSalaryStructure(emp.EMPNO, 600000, { actorLabel: "hr@test.com" });
            await createSalaryStructure(emp.EMPNO, 650000, { actorLabel: "hr@test.com" }, "raise");

            const currentReq = createMockReq({ user: { id: 1, role: Role.HR }, params: { empNo: emp.EMPNO }, query: {} });
            const currentRes = createMockRes();
            await getSalaryStructureForEmployee(currentReq, currentRes);
            expect(currentRes.body.data.ctcAnnual).toBe(650000);

            const historyReq = createMockReq({ user: { id: 1, role: Role.HR }, params: { empNo: emp.EMPNO }, query: { history: "true" } });
            const historyRes = createMockRes();
            await getSalaryStructureForEmployee(historyReq, historyRes);
            expect(historyRes.body.data.length).toBe(2);
        });
    });
});
