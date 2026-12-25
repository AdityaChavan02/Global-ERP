import { afterAll, describe, expect, it } from "vitest";
import jwt from "jsonwebtoken";
import request from "supertest";
import app from "../../src/app";
import { cleanupTestEmployees, testEmpno, testPrisma } from "../helpers/testDb";

const JWT_SECRET = process.env.JWT_SECRET || "your_very_secret_key_123";

describe("HR and Admin department boundary", () => {
    afterAll(async () => {
        await cleanupTestEmployees("TEST-DEPTBOUNDARY");
        await testPrisma.$disconnect();
    });

    // Owner's rule, 2026-12-24: HR access can be given to anyone, whatever their department.
    it("gives HR access to anyone who is given the HR pack, and to nobody else", async () => {
        const make = async (packs: string[]) => {
            const empno = testEmpno("DEPTBOUNDARY");
            await testPrisma.employee.create({ data: { EMPNO: empno, name: "Laser Person", department: "Laser", presentEmail: `${empno}@example.test` } });
            const user = await testPrisma.user.create({ data: { employee_id: empno, username: empno, email: `${empno}@example.test`, password_hash: "x", role: "JUNIOR", accessPacks: packs } as never });
            const token = jwt.sign({ id: user.id, employee_id: empno, empno, role: "JUNIOR" }, JWT_SECRET, { expiresIn: "15m" });
            return (await request(app).get("/api/employees").set("Cookie", [`access_token=${token}`])).status;
        };
        expect(await make(["HR"])).toBe(200);
        expect(await make([])).toBe(403);
    });
});
