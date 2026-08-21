import { describe, it, expect, afterAll } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import app from "../../src/app";
import { testPrisma, testEmpno, cleanupTestEmployees } from "../helpers/testDb";

const JWT_SECRET = process.env.JWT_SECRET || "your_very_secret_key_123";

function tokenFor(empno: string, id: number) {
    return jwt.sign({ id, email: `${empno}@example.test`, employee_id: empno, department_id: null, role: "EMPLOYEE" }, JWT_SECRET, { expiresIn: "15m" });
}

/**
 * offerLetterRoutes.ts and policyConfigRoutes.ts are mounted at the shared
 * "/api" prefix (see app.ts) alongside every other HRMS router, including
 * leaveRoutes/notificationRoutes which are mounted AFTER them. Both used to
 * gate their own routes with an unscoped `router.use(authMiddleware,
 * requireAuth, requireRole(HR, ADMIN))` — which Express runs for EVERY
 * request that reaches that router, not just ones matching that router's own
 * paths. That silently 403'd non-HR/ADMIN users out of completely unrelated
 * endpoints (leave, comp-off, notifications) mounted later in the chain,
 * discovered while building the Leave/Comp-off/Approval frontend screens.
 */
describe("Route mounting: an HR-only router's gate must not leak into sibling routers", () => {
    afterAll(async () => {
        await cleanupTestEmployees("TEST-RBACMOUNT");
        await testPrisma.$disconnect();
    });

    it("an EMPLOYEE-role user can reach /api/leave/my-balance despite offer-letters/policy-config routers being mounted earlier", async () => {
        const empno = testEmpno("RBACMOUNT");
        await testPrisma.employee.create({ data: { EMPNO: empno, name: "Route Mount Test", presentEmail: `${empno}@example.test` } });

        const res = await request(app).get("/api/leave/my-balance").set("Cookie", [`access_token=${tokenFor(empno, 999001)}`]);

        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
    });

    it("an EMPLOYEE-role user can reach /api/notifications/unread-count despite the same routers being mounted earlier", async () => {
        const empno = testEmpno("RBACMOUNT");
        await testPrisma.employee.create({ data: { EMPNO: empno, name: "Route Mount Test", presentEmail: `${empno}@example.test` } });

        const res = await request(app).get("/api/notifications/unread-count").set("Cookie", [`access_token=${tokenFor(empno, 999002)}`]);

        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
    });

    it("an EMPLOYEE-role user is still correctly rejected from the actual HR-only endpoints", async () => {
        const empno = testEmpno("RBACMOUNT");
        await testPrisma.employee.create({ data: { EMPNO: empno, name: "Route Mount Test", presentEmail: `${empno}@example.test` } });
        const token = tokenFor(empno, 999003);

        const offerLettersRes = await request(app).get("/api/offer-letters").set("Cookie", [`access_token=${token}`]);
        expect(offerLettersRes.status).toBe(403);

        const policyRes = await request(app).get("/api/policy-config").set("Cookie", [`access_token=${token}`]);
        expect(policyRes.status).toBe(403);
    });
});
