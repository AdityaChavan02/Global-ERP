import { describe, it, expect, afterAll } from "vitest";
import { runYearEndCLSLLapseForEmployee, runBiennialElCapForEmployee } from "../../src/jobs/leaveYearEnd.job";
import { testPrisma, testEmpno, cleanupTestEmployees } from "../helpers/testDb";
import { PolicyConfigService } from "../../src/services/policyConfig.service";

async function makeEmployee() {
    const empno = testEmpno("YE");
    return testPrisma.employee.create({ data: { EMPNO: empno, name: "Year End Test", presentEmail: `${empno}@example.test`, status: "ACTIVE" } });
}

describe("Year-end leave settlement (HRMS spec 5.7.1 / 5.7.2, confirmed policy)", () => {
    afterAll(async () => {
        await testPrisma.leaveAccrualLog.deleteMany({});
        await testPrisma.leaveBalance.deleteMany({});
        await cleanupTestEmployees();
        await testPrisma.$disconnect();
    });

    it("casual leave carries into the new year by default; only sick leave lapses", async () => {
        const emp = await makeEmployee();
        await testPrisma.leaveBalance.create({ data: { employeeId: emp.EMPNO, leaveType: "CL", accrued: 4.5, used: 1 } });
        await testPrisma.leaveBalance.create({ data: { employeeId: emp.EMPNO, leaveType: "SL", accrued: 6, used: 0 } });

        await runYearEndCLSLLapseForEmployee(emp.EMPNO, 2026);

        const cl = await testPrisma.leaveBalance.findUnique({ where: { employeeId_leaveType: { employeeId: emp.EMPNO, leaveType: "CL" } } });
        const sl = await testPrisma.leaveBalance.findUnique({ where: { employeeId_leaveType: { employeeId: emp.EMPNO, leaveType: "SL" } } });
        expect(cl?.accrued).toBe(4.5);
        expect(cl?.used).toBe(1);
        expect(sl?.accrued).toBe(0);
    });

    it("with lapsing switched on, unused CL/SL lapse to zero at year-end with no carry-forward and no payout", async () => {
        await PolicyConfigService.set("leave.cl.lapse_at_year_end", true, { actorLabel: "test" });
        const emp = await makeEmployee();
        await testPrisma.leaveBalance.create({ data: { employeeId: emp.EMPNO, leaveType: "CL", accrued: 4.5, used: 1 } });
        await testPrisma.leaveBalance.create({ data: { employeeId: emp.EMPNO, leaveType: "SL", accrued: 6, used: 0 } });

        await runYearEndCLSLLapseForEmployee(emp.EMPNO, 2026);

        const cl = await testPrisma.leaveBalance.findUnique({ where: { employeeId_leaveType: { employeeId: emp.EMPNO, leaveType: "CL" } } });
        const sl = await testPrisma.leaveBalance.findUnique({ where: { employeeId_leaveType: { employeeId: emp.EMPNO, leaveType: "SL" } } });
        expect(cl?.accrued).toBe(0);
        expect(cl?.used).toBe(0);
        expect(cl?.carriedForward).toBe(0);
        expect(sl?.accrued).toBe(0);

        const logs = await testPrisma.leaveAccrualLog.findMany({ where: { employeeId: emp.EMPNO, reason: "year_end_lapse:2026" } });
        expect(logs.length).toBe(2);
        expect(logs.find((l) => l.leaveType === "CL")?.amount).toBe(-3.5); // 4.5 accrued - 1 used
        await PolicyConfigService.set("leave.cl.lapse_at_year_end", false, { actorLabel: "test" });
    });

    it("running the CL/SL lapse twice for the same year does not double-log or change the balance again", async () => {
        await PolicyConfigService.set("leave.cl.lapse_at_year_end", true, { actorLabel: "test" });
        const emp = await makeEmployee();
        await testPrisma.leaveBalance.create({ data: { employeeId: emp.EMPNO, leaveType: "CL", accrued: 6, used: 0 } });

        await runYearEndCLSLLapseForEmployee(emp.EMPNO, 2026);
        await runYearEndCLSLLapseForEmployee(emp.EMPNO, 2026); // retry

        const logs = await testPrisma.leaveAccrualLog.findMany({ where: { employeeId: emp.EMPNO, leaveType: "CL", reason: "year_end_lapse:2026" } });
        expect(logs.length).toBe(1);
        await PolicyConfigService.set("leave.cl.lapse_at_year_end", false, { actorLabel: "test" });
    });

    it("EL beyond the 45-day cap lapses (never encashed) at the biennial checkpoint, per confirmed policy", async () => {
        const emp = await makeEmployee();
        await testPrisma.leaveBalance.create({ data: { employeeId: emp.EMPNO, leaveType: "EL", accrued: 50, used: 2 } }); // 48 net available

        await runBiennialElCapForEmployee(emp.EMPNO, "2026-2027");

        const el = await testPrisma.leaveBalance.findUnique({ where: { employeeId_leaveType: { employeeId: emp.EMPNO, leaveType: "EL" } } });
        expect(el?.carriedForward).toBe(45);
        expect(el?.accrued).toBe(0);
        expect(el?.used).toBe(0);

        const log = await testPrisma.leaveAccrualLog.findFirst({ where: { employeeId: emp.EMPNO, leaveType: "EL", reason: "biennial_cap:2026-2027" } });
        expect(log?.amount).toBe(-3); // 48 - 45 lapsed
    });

    it("EL under the 45-day cap is fully preserved as carried-forward, nothing lapses", async () => {
        const emp = await makeEmployee();
        await testPrisma.leaveBalance.create({ data: { employeeId: emp.EMPNO, leaveType: "EL", accrued: 20, used: 5 } }); // 15 net

        await runBiennialElCapForEmployee(emp.EMPNO, "2026-2027");

        const el = await testPrisma.leaveBalance.findUnique({ where: { employeeId_leaveType: { employeeId: emp.EMPNO, leaveType: "EL" } } });
        expect(el?.carriedForward).toBe(15);
    });

    it("running the biennial cap twice for the same biennium does not double-lapse", async () => {
        const emp = await makeEmployee();
        await testPrisma.leaveBalance.create({ data: { employeeId: emp.EMPNO, leaveType: "EL", accrued: 50, used: 0 } });

        await runBiennialElCapForEmployee(emp.EMPNO, "2026-2027");
        await runBiennialElCapForEmployee(emp.EMPNO, "2026-2027"); // retry

        const el = await testPrisma.leaveBalance.findUnique({ where: { employeeId_leaveType: { employeeId: emp.EMPNO, leaveType: "EL" } } });
        expect(el?.carriedForward).toBe(45); // unchanged by the retry, not re-capped from a smaller pool
    });
});
