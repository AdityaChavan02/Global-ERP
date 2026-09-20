import { describe, it, expect, afterAll } from "vitest";
import { importEmployees } from "../../src/controllers/employeeImportController";
import { ingestPunches } from "../../src/services/biometricAttendance.service";
import { testPrisma, testEmpno, cleanupTestEmployees } from "../helpers/testDb";
import { createMockReq, createMockRes } from "../helpers/mockExpress";

const SN = "TEST-IMPORT-01";

async function runImport(body: unknown) {
    const req = createMockReq({ body, user: { id: 1, email: "hr@test" } });
    const res = createMockRes();
    await importEmployees(req as never, res as never);
    return res.body as Record<string, unknown>;
}

describe("Bulk employee import", () => {
    afterAll(async () => {
        await testPrisma.biometricPunch.deleteMany({ where: { deviceSerial: SN } });
        await testPrisma.attendanceRecord.deleteMany({ where: { employeeId: { startsWith: "TEST-IMP" } } });
        await cleanupTestEmployees("TEST-IMP");
        await testPrisma.$disconnect();
    });

    it("creates new rows, updates existing ones, and reports bad rows", async () => {
        const a = testEmpno("IMP"); // new
        const b = testEmpno("IMP"); // exists -> update
        await testPrisma.employee.create({ data: { EMPNO: b, name: "Old Name", status: "ACTIVE" } });

        const out = await runImport({
            rows: [
                { EMPNO: a, name: "Alpha", designation: "Engineer" },
                { EMPNO: b, name: "New Name" },
                { EMPNO: "", name: "no id" },
                { EMPNO: testEmpno("IMP"), name: "Bad Status", status: "WAT" },
            ],
        });

        expect(out.created).toEqual([a]);
        expect(out.updated).toEqual([b]);
        expect((out.skipped as unknown[]).length).toBe(2);
        expect((await testPrisma.employee.findUnique({ where: { EMPNO: b } }))?.name).toBe("New Name");
    });

    it("normalises EMPNO and resolves punches that were waiting on it", async () => {
        const code = testEmpno("IMP");
        // a punch lands first, before the employee exists
        const day = new Date(); day.setDate(day.getDate() - 3);
        const inAt = new Date(day); inAt.setHours(9, 30, 0, 0);
        const outAt = new Date(day); outAt.setHours(18, 30, 0, 0);
        await ingestPunches({
            deviceSerial: SN,
            events: [inAt, outAt].map((d) => ({ deviceUserId: code, punchAt: d, deviceStatus: "0", verifyMode: "1", rawLine: `${code}\t${d.toISOString()}` })),
        });
        expect(await testPrisma.attendanceRecord.count({ where: { employeeId: code } })).toBe(0);

        // import with a messy version of the same code
        const out = await runImport({ rows: [{ EMPNO: ` ${code.toLowerCase()} `, name: "Waited" }] });
        expect(out.created).toEqual([code]);
        expect((out.biometricReconcile as { reResolved: number }).reResolved).toBe(2);

        const rec = await testPrisma.attendanceRecord.findFirst({ where: { employeeId: code } });
        expect(rec?.punchIn?.getTime()).toBe(inAt.getTime());
    });

    it("links reporting managers in a second pass", async () => {
        const mgr = testEmpno("IMP");
        const report = testEmpno("IMP");
        const out = await runImport({
            rows: [
                { EMPNO: report, name: "Report", reportingManagerEmpno: mgr }, // manager defined later in the file
                { EMPNO: mgr, name: "Manager" },
            ],
        });
        expect(out.managersUnresolved).toEqual([]);
        expect((await testPrisma.employee.findUnique({ where: { EMPNO: report } }))?.reportingManagerId).toBe(mgr);
    });
});
