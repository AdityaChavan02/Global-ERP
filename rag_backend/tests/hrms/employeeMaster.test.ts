import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { Role } from "@prisma/client";
import {
    getEmployees,
    getEmployeeByEmpNo,
    updateEmployee,
    deleteEmployee,
    revealEmployeePiiField,
    wouldCreateManagerCycle,
} from "../../src/controllers/employeeController";
import { testPrisma, testEmpno, cleanupTestEmployees } from "../helpers/testDb";
import { createMockReq, createMockRes } from "../helpers/mockExpress";

async function makeEmployee(overrides: Partial<{ EMPNO: string; name: string; presentEmail: string; reportingManagerId: string | null; aadhaar: string; panNo: string }> = {}) {
    const empno = overrides.EMPNO ?? testEmpno("EMP");
    return testPrisma.employee.create({
        data: {
            EMPNO: empno,
            name: overrides.name ?? "Test Employee",
            presentEmail: overrides.presentEmail ?? `${empno}@example.test`,
            reportingManagerId: overrides.reportingManagerId ?? null,
            aadhaar: overrides.aadhaar,
            panNo: overrides.panNo,
        },
    });
}

describe("Employee Master (HRMS spec 5.1)", () => {
    afterAll(async () => {
        await cleanupTestEmployees();
        await testPrisma.$disconnect();
    });

    describe("reporting-manager cycle detection", () => {
        it("direct self-reference is rejected", async () => {
            const a = await makeEmployee();
            expect(await wouldCreateManagerCycle(a.EMPNO, a.EMPNO)).toBe(true);
        });

        it("a 2-hop cycle (A -> B -> A) is detected", async () => {
            const a = await makeEmployee();
            const b = await makeEmployee({ reportingManagerId: a.EMPNO }); // B reports to A
            // Now try to make A report to B -> would close the loop
            expect(await wouldCreateManagerCycle(a.EMPNO, b.EMPNO)).toBe(true);
        });

        it("a 3-hop cycle (A -> B -> C -> A) is detected", async () => {
            const a = await makeEmployee();
            const b = await makeEmployee({ reportingManagerId: a.EMPNO }); // B -> A
            const c = await makeEmployee({ reportingManagerId: b.EMPNO }); // C -> B
            expect(await wouldCreateManagerCycle(a.EMPNO, c.EMPNO)).toBe(true);
        });

        it("a valid (acyclic) reassignment is allowed", async () => {
            const a = await makeEmployee();
            const b = await makeEmployee();
            expect(await wouldCreateManagerCycle(b.EMPNO, a.EMPNO)).toBe(false);
        });

        it("updateEmployee rejects a request that would create a cycle", async () => {
            const a = await makeEmployee();
            const b = await makeEmployee({ reportingManagerId: a.EMPNO });

            const req = createMockReq({
                user: { id: 1, email: "hr@test.com", role: Role.HR },
                params: { empNo: a.EMPNO },
                body: { reportingManagerId: b.EMPNO },
            });
            const res = createMockRes();
            await updateEmployee(req, res);

            expect(res.statusCode).toBe(400);
            expect(res.body.message).toMatch(/cycle/i);

            const stillUnchanged = await testPrisma.employee.findUnique({ where: { EMPNO: a.EMPNO } });
            expect(stillUnchanged?.reportingManagerId).toBeNull();
        });
    });

    describe("duplicate email handling", () => {
        it("updateEmployee rejects an email already used by another employee", async () => {
            const a = await makeEmployee({ presentEmail: "shared@example.test" });
            const b = await makeEmployee();

            const req = createMockReq({
                user: { id: 1, email: "hr@test.com", role: Role.HR },
                params: { empNo: b.EMPNO },
                body: { presentEmail: "shared@example.test" },
            });
            const res = createMockRes();
            await updateEmployee(req, res);

            expect(res.statusCode).toBe(400);
            expect(res.body.message).toMatch(/already used/i);
        });

        it("updateEmployee allows an employee to keep their own unchanged email", async () => {
            const a = await makeEmployee({ presentEmail: "keep-mine@example.test" });
            const req = createMockReq({
                user: { id: 1, email: "hr@test.com", role: Role.HR },
                params: { empNo: a.EMPNO },
                body: { presentEmail: "keep-mine@example.test", designation: "Engineer" },
            });
            const res = createMockRes();
            await updateEmployee(req, res);
            expect(res.statusCode).toBe(200);
        });
    });

    describe("soft-delete / exit (never hard-deletes)", () => {
        it("marks the employee EXITED instead of removing the row, and excludes them from the default active list", async () => {
            const a = await makeEmployee();

            const req = createMockReq({ user: { id: 1, email: "hr@test.com", role: Role.HR }, params: { empNo: a.EMPNO } });
            const res = createMockRes();
            await deleteEmployee(req, res);
            expect(res.statusCode).toBe(200);

            const stillExists = await testPrisma.employee.findUnique({ where: { EMPNO: a.EMPNO } });
            expect(stillExists).not.toBeNull();
            expect(stillExists?.status).toBe("EXITED");
            expect(stillExists?.exitDate).not.toBeNull();

            // Excluded from active headcount (default list)...
            const listReq = createMockReq({
                user: { id: 1, role: Role.HR },
                query: { search: a.EMPNO },
            });
            const listRes = createMockRes();
            await getEmployees(listReq, listRes);
            const activeIds = listRes.body.data.map((e: any) => e.EMPNO);
            expect(activeIds).not.toContain(a.EMPNO);

            // ...but still individually resolvable for historical records.
            const getReq = createMockReq({
                user: { id: 1, role: Role.HR },
                employee: null,
                directReportEmpnos: new Set(),
                params: { empNo: a.EMPNO },
            });
            const getRes = createMockRes();
            await getEmployeeByEmpNo(getReq, getRes);
            expect(getRes.statusCode).toBe(200);
            expect(getRes.body.status).toBe("EXITED");
        });

        it("exiting an already-exited employee is acknowledged, not silently re-applied", async () => {
            const a = await makeEmployee();
            const req1 = createMockReq({ user: { id: 1, email: "hr@test.com", role: Role.HR }, params: { empNo: a.EMPNO } });
            await deleteEmployee(req1, createMockRes());

            const req2 = createMockReq({ user: { id: 1, email: "hr@test.com", role: Role.HR }, params: { empNo: a.EMPNO } });
            const res2 = createMockRes();
            await deleteEmployee(req2, res2);
            // Removing someone who is already removed is not an error: it answers 200 and says so, and changes nothing.
            expect(res2.statusCode).toBe(200);
            expect(String(res2.body.message)).toContain("already removed");
        });
    });

    describe("PII masking on read, reveal on demand", () => {
        it("getEmployeeByEmpNo returns a masked aadhaar to HR by default; PAN is shown to HR (owner decision, 14 Nov)", async () => {
            const a = await makeEmployee({ aadhaar: "123456789012", panNo: "ABCDE1234F" });
            const req = createMockReq({
                user: { id: 1, role: Role.HR },
                employee: null,
                directReportEmpnos: new Set(),
                params: { empNo: a.EMPNO },
            });
            const res = createMockRes();
            await getEmployeeByEmpNo(req, res);
            expect(res.body.aadhaar).toBe("XXXX XXXX 9012");
            expect(res.body.panNo).toBe("ABCDE1234F");
        });

        it("revealEmployeePiiField returns the real unmasked value and is audit-logged", async () => {
            const a = await makeEmployee({ aadhaar: "123456789012" });
            const req = createMockReq({
                user: { id: 1, email: "hr@test.com", role: Role.HR },
                params: { empNo: a.EMPNO },
                body: { field: "aadhaar" },
            });
            const res = createMockRes();
            await revealEmployeePiiField(req, res);
            expect(res.statusCode).toBe(200);
            expect(res.body.value).toBe("123456789012");

            const auditRows = await testPrisma.auditLog.findMany({
                where: { moduleName: "HRMS.PII", recordId: a.EMPNO },
            });
            expect(auditRows.length).toBeGreaterThan(0);
        });

        it("a PUT that echoes back the masked value does not overwrite the real stored aadhaar", async () => {
            const a = await makeEmployee({ aadhaar: "123456789012" });
            const req = createMockReq({
                user: { id: 1, email: "hr@test.com", role: Role.HR },
                params: { empNo: a.EMPNO },
                body: { aadhaar: "XXXX XXXX 9012", designation: "Senior Engineer" },
            });
            const res = createMockRes();
            await updateEmployee(req, res);
            expect(res.statusCode).toBe(200);

            const stored = await testPrisma.employee.findUnique({ where: { EMPNO: a.EMPNO } });
            expect(stored?.aadhaar).toBe("123456789012");
            expect(stored?.designation).toBe("Senior Engineer");
        });
    });

    describe("manager-scoped read access", () => {
        it("a manager listing employees only sees their direct reports, with basic fields only", async () => {
            const mgr = await makeEmployee();
            const report = await makeEmployee({ reportingManagerId: mgr.EMPNO, aadhaar: "999988887777" });
            const stranger = await makeEmployee();

            const req = createMockReq({
                user: { id: 5, role: Role.EMPLOYEE },
                employee: { EMPNO: mgr.EMPNO, reportingManagerId: null, status: "ACTIVE" },
                directReportEmpnos: new Set([report.EMPNO]),
                query: {},
            });
            const res = createMockRes();
            await getEmployees(req, res);

            const ids = res.body.data.map((e: any) => e.EMPNO);
            expect(ids).toContain(report.EMPNO);
            expect(ids).not.toContain(stranger.EMPNO);
            expect(res.body.data[0].aadhaar).toBeUndefined(); // basic fields only, no PII
        });

        it("an employee with no direct reports gets 403 on the org listing endpoint", async () => {
            const solo = await makeEmployee();
            const req = createMockReq({
                user: { id: 6, role: Role.EMPLOYEE },
                employee: { EMPNO: solo.EMPNO, reportingManagerId: null, status: "ACTIVE" },
                directReportEmpnos: new Set(),
            });
            const res = createMockRes();
            await getEmployees(req, res);
            expect(res.statusCode).toBe(403);
        });
    });
});
