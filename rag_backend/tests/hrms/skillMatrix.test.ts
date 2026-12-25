import { describe, it, expect, beforeAll, afterAll } from "vitest";
import jwt from "jsonwebtoken";
import type { AddressInfo } from "net";
import type { Server } from "http";
import { testPrisma as db } from "../helpers/testDb";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.JWT_SECRET = "test-only-secret-that-is-long-enough-for-the-app";

let server: Server, url = "";
const tag = `M${Date.now() % 100000}`;
const staff: Record<string, string> = {};
const call = async (path: string, bearer: string, method = "GET", body?: object) => {
    const res = await fetch(url + path, { method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${bearer}` }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, body: await res.json().catch(() => ({})) as any };
};

beforeAll(async () => {
    const app = (await import("../../src/app")).default;
    server = app.listen(0);
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    await db.organization.upsert({ where: { id: "default-org" }, update: {}, create: { id: "default-org", name: "Test", slug: "test" } as never });
    for (const [k, dept] of [["trainer", "Training & HR"], ["other", "Laser"]]) {
        const empno = `${tag}-${k}`;
        await db.employee.create({ data: { EMPNO: empno, name: k, department: dept } as never });
        const u = await db.user.create({ data: { employee_id: empno, username: empno, email: `${empno}@test.invalid`, password_hash: "x", role: "JUNIOR" } });
        staff[k] = jwt.sign({ id: u.id, employee_id: empno, empno, role: "JUNIOR" }, process.env.JWT_SECRET!);
    }
}, 180_000);
afterAll(async () => { server?.close(); await db.$disconnect(); });

describe("skill matrix", () => {
    it("is closed to a person without Training", async () => {
        expect((await call("/api/training/matrix", staff.other)).status).toBe(403);
        expect((await call("/api/training/skills/standard", staff.other, "POST")).status).toBe(403);
    });

    it("loads the standard lists once, keeps every rating and shows the gap", async () => {
        const t = staff.trainer;
        await call("/api/training/skills/standard", t, "POST");
        const again = await call("/api/training/skills/standard", t, "POST");
        expect([again.status, again.body]).toEqual([200, { success: true, added: 0 }]);
        const m = await call("/api/training/matrix?group=Machine%20Shop", t);
        expect(m.status).toBe(200);
        expect(m.body.skills).toHaveLength(10);
        const skillId = m.body.skills[0].id;
        for (const currentLevel of [1, 2]) {
            expect((await call("/api/training/employee-skills", t, "PUT", { employeeId: `${tag}-other`, skillId, requiredLevel: 4, currentLevel })).status).toBe(200);
        }
        const history = await call(`/api/training/skill-history/${tag}-other/${skillId}`, t);
        expect(history.body.history.map((h: any) => h.current)).toEqual([2, 1]);
        const after = await call("/api/training/matrix?group=Machine%20Shop&department=Laser", t);
        const person = after.body.people.find((p: any) => p.id === `${tag}-other`);
        expect(person.ratings[skillId]).toMatchObject({ required: 4, current: 2, reviewDue: false });
    });
});
