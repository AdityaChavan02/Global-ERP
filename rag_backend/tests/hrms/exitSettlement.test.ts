import { describe, it, expect, afterAll } from "vitest";
import { LeaveType } from "@prisma/client";
import { getSettlementSuggestion, ExitSettlementError } from "../../src/services/exitSettlement.service";
import { testPrisma, testEmpno, cleanupTestEmployees } from "../helpers/testDb";

async function seedEmployee(opts: { doj?: string; lwd?: string; withSalary?: boolean; elBalance?: number }) {
    const empno = testEmpno("EXITFF");
    await testPrisma.employee.create({
        data: { EMPNO: empno, name: "Exit FF Test", presentEmail: `${empno}@example.test`, status: "ACTIVE", dateOfJoining: new Date(opts.doj ?? "2020-01-01") },
    });
    await testPrisma.exitCase.create({
        data: { employeeId: empno, employeeName: "Exit FF Test", lastWorkingDay: opts.lwd ?? "2026-06-15", status: "Open" },
    });
    if (opts.withSalary) {
        await testPrisma.salaryStructure.create({
            data: {
                employeeId: empno,
                ctcAnnual: 1200000, basicAnnual: 600000, hraAnnual: 240000, conveyanceAnnual: 0, medicalAnnual: 0,
                flexiAnnual: 0, grossAnnual: 1095000, ptAnnual: 2500, pfEmployeeAnnual: 21600, pfEmployerAnnual: 21600,
                gratuityAnnual: 28846, netAnnual: 1000000, effectiveFrom: new Date("2020-01-01"), effectiveTo: null,
            },
        });
    }
    if (typeof opts.elBalance === "number") {
        await testPrisma.leaveBalance.create({
            data: { employeeId: empno, leaveType: LeaveType.EL, accrued: opts.elBalance, used: 0, pending: 0, carriedForward: 0 },
        });
    }
    return empno;
}

describe("F12 - full and final settlement suggestion", () => {
    afterAll(async () => {
        await testPrisma.leaveBalance.deleteMany({ where: { employeeId: { startsWith: "TEST-EXITFF" } } });
        await testPrisma.salaryStructure.deleteMany({ where: { employeeId: { startsWith: "TEST-EXITFF" } } });
        await testPrisma.exitCase.deleteMany({ where: { employeeId: { startsWith: "TEST-EXITFF" } } });
        await cleanupTestEmployees("TEST-EXITFF");
        await testPrisma.$disconnect();
    });

    it("computes salary payable for the days up to the last working day", async () => {
        const empno = await seedEmployee({ lwd: "2026-06-15", withSalary: true, elBalance: 0 });
        const s = await getSettlementSuggestion(empno);
        // 1,095,000 / 365 * 15 = 45,000
        expect(s.lines["Salary payable (days)"]).toBeCloseTo(45000, 0);
    });

    it("computes leave encashment on unused earned leave at the basic day rate", async () => {
        const empno = await seedEmployee({ lwd: "2026-06-30", withSalary: true, elBalance: 10 });
        const s = await getSettlementSuggestion(empno);
        // 600,000 / 365 * 10 ~= 16,438.36
        expect(s.lines["Leave encashment"]).toBeCloseTo(16438.36, 1);
    });

    it("includes gratuity once five years are completed", async () => {
        const empno = await seedEmployee({ doj: "2018-01-01", lwd: "2026-06-15", withSalary: true, elBalance: 0 });
        const s = await getSettlementSuggestion(empno);
        expect(s.lines["Gratuity"]).toBeGreaterThan(0);
    });

    it("omits gratuity below five years", async () => {
        const empno = await seedEmployee({ doj: "2024-01-01", lwd: "2026-06-15", withSalary: true, elBalance: 0 });
        const s = await getSettlementSuggestion(empno);
        expect(s.lines.Gratuity).toBeUndefined();
    });

    it("rejects when there is no salary structure", async () => {
        const empno = await seedEmployee({ withSalary: false });
        await expect(getSettlementSuggestion(empno)).rejects.toThrow(ExitSettlementError);
    });

    it("rejects when the last working day is not set", async () => {
        const empno = testEmpno("EXITFF");
        await testPrisma.employee.create({ data: { EMPNO: empno, name: "No LWD", presentEmail: `${empno}@example.test`, status: "ACTIVE", dateOfJoining: new Date("2020-01-01") } });
        await testPrisma.exitCase.create({ data: { employeeId: empno, employeeName: "No LWD", status: "Open" } });
        await testPrisma.salaryStructure.create({
            data: {
                employeeId: empno, ctcAnnual: 1, basicAnnual: 1, hraAnnual: 0, conveyanceAnnual: 0, medicalAnnual: 0,
                flexiAnnual: 0, grossAnnual: 1, ptAnnual: 0, pfEmployeeAnnual: 0, pfEmployerAnnual: 0, gratuityAnnual: 0,
                netAnnual: 1, effectiveFrom: new Date("2020-01-01"), effectiveTo: null,
            },
        });
        await expect(getSettlementSuggestion(empno)).rejects.toThrow(/last working day/i);
    });
});
