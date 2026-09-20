import { afterAll, describe, expect, it } from "vitest";
import jwt from "jsonwebtoken";
import request from "supertest";
import app from "../../src/app";
import { cleanupTestEmployees, testEmpno, testPrisma } from "../helpers/testDb";

const JWT_SECRET = process.env.JWT_SECRET || "your_very_secret_key_123";

function tokenFor(role: "HR" | "ADMIN", departmentId: "dept-hr" | "dept-admin") {
    return jwt.sign(
        { id: 991001, email: `${role.toLowerCase()}@example.test`, employee_id: "", department_id: departmentId, role },
        JWT_SECRET,
        { expiresIn: "15m" }
    );
}

describe("HR and Admin department boundary", () => {
    afterAll(async () => {
        await cleanupTestEmployees("TEST-DEPTBOUNDARY");
        await testPrisma.$disconnect();
    });

    it("allows Admin to read every Employee Master row but blocks a master-data mutation", async () => {
        const empno = testEmpno("DEPTBOUNDARY");
        await testPrisma.employee.create({ data: { EMPNO: empno, name: "Boundary Test", presentEmail: `${empno}@example.test` } });
        const adminToken = tokenFor("ADMIN", "dept-admin");

        const list = await request(app)
            .get(`/api/employees?search=${encodeURIComponent(empno)}`)
            .set("Cookie", [`access_token=${adminToken}`]);
        expect(list.status).toBe(200);
        expect(list.body.data.map((employee: { EMPNO: string }) => employee.EMPNO)).toContain(empno);

        const update = await request(app)
            .put(`/api/employee/${encodeURIComponent(empno)}`)
            .set("Cookie", [`access_token=${adminToken}`])
            .send({ designation: "Must Not Be Written" });
        expect(update.status).toBe(403);
    });

    it("rejects an HR role if its department is Admin", async () => {
        const invalidToken = tokenFor("HR", "dept-admin");
        const response = await request(app)
            .get("/api/employees")
            .set("Cookie", [`access_token=${invalidToken}`]);
        expect(response.status).toBe(403);
    });
});
