import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { testPrisma } from "../helpers/testDb";
import { createRlsClient, disconnectRlsClient } from "../../src/prisma/rlsClient";
import { resetPmgRls } from "../helpers/rlsFixture";
import type { RlsClaims } from "../../src/auth/rlsClaims";

/**
 * Proves the RLS client mechanism end to end against a real Postgres:
 * claims are injected per query, are transaction-local (no leak between
 * operations or between request-scoped clients), and both model ops and
 * raw queries are covered.
 *
 * Requires RLS_DATABASE_URL pointing at the same test DB as the
 * least-privilege `erp_app` role.
 */

const claims = (over: Partial<RlsClaims>): RlsClaims => ({
    empno: "",
    role: "EMPLOYEE",
    department_id: "",
    email: "",
    ...over,
});

const P1 = "RLSTEST-0001";
const P2 = "RLSTEST-0002";

describe("RLS-bound Prisma client", () => {
    beforeAll(async () => {
        if (!process.env.RLS_DATABASE_URL) {
            throw new Error("RLS_DATABASE_URL must be set for this test (erp_app role on the test DB)");
        }
        // Isolate from the generated project-cluster policies other test
        // files apply to this shared DB.
        await resetPmgRls();
        await testPrisma.pmgProject.deleteMany({ where: { projectId: { startsWith: "RLSTEST-" } } });
        await testPrisma.pmgProject.createMany({
            data: [
                { id: `rlst-${P1}`, srNo: 9001, projectId: P1, projectName: "RLS One" },
                { id: `rlst-${P2}`, srNo: 9002, projectId: P2, projectName: "RLS Two" },
            ],
        });
        // Enable + FORCE RLS (FORCE so the table owner is also subject to it,
        // mirroring what the rollout migration will do), plus a claims-based
        // policy: only ADMINs, or the employee named in `empno`, may read.
        await testPrisma.$executeRawUnsafe(`ALTER TABLE "pmg_projects" ENABLE ROW LEVEL SECURITY`);
        await testPrisma.$executeRawUnsafe(`ALTER TABLE "pmg_projects" FORCE ROW LEVEL SECURITY`);
        await testPrisma.$executeRawUnsafe(`
            CREATE POLICY rlstest_select ON "pmg_projects" FOR SELECT USING (
                (current_setting('request.jwt.claims', true)::json->>'role') = 'ADMIN'
                OR "projectId" = 'RLSTEST-0001'
                   AND (current_setting('request.jwt.claims', true)::json->>'empno') = 'OWNER-1'
            )
        `);
    });

    afterAll(async () => {
        await resetPmgRls();
        await testPrisma.$executeRawUnsafe(`DROP POLICY IF EXISTS rlstest_select ON "pmg_projects"`);
        await testPrisma.$executeRawUnsafe(`ALTER TABLE "pmg_projects" NO FORCE ROW LEVEL SECURITY`);
        await testPrisma.$executeRawUnsafe(`ALTER TABLE "pmg_projects" DISABLE ROW LEVEL SECURITY`);
        await testPrisma.pmgProject.deleteMany({ where: { projectId: { startsWith: "RLSTEST-" } } });
        await disconnectRlsClient();
        await testPrisma.$disconnect();
    });

    it("an ADMIN client sees all rows", async () => {
        const db = createRlsClient(claims({ role: "ADMIN" }));
        const rows = await db.pmgProject.findMany({ where: { projectId: { startsWith: "RLSTEST-" } } });
        expect(rows.map((r) => r.projectId).sort()).toEqual([P1, P2]);
    });

    it("a non-admin client sees only rows its claims unlock", async () => {
        const db = createRlsClient(claims({ role: "EMPLOYEE", empno: "OWNER-1" }));
        const rows = await db.pmgProject.findMany({ where: { projectId: { startsWith: "RLSTEST-" } } });
        expect(rows.map((r) => r.projectId)).toEqual([P1]);
    });

    it("a client with no unlocking claims sees nothing", async () => {
        const db = createRlsClient(claims({ role: "EMPLOYEE", empno: "SOMEONE-ELSE" }));
        const rows = await db.pmgProject.findMany({ where: { projectId: { startsWith: "RLSTEST-" } } });
        expect(rows).toHaveLength(0);
    });

    it("claims do not leak between request-scoped clients on the shared pool", async () => {
        const admin = createRlsClient(claims({ role: "ADMIN" }));
        const nobody = createRlsClient(claims({ role: "EMPLOYEE", empno: "SOMEONE-ELSE" }));
        // Interleave to force connection reuse across differing claims.
        for (let i = 0; i < 5; i++) {
            const a = await admin.pmgProject.count({ where: { projectId: { startsWith: "RLSTEST-" } } });
            const n = await nobody.pmgProject.count({ where: { projectId: { startsWith: "RLSTEST-" } } });
            expect(a).toBe(2);
            expect(n).toBe(0);
        }
    });

    it("raw queries through the client are also claim-scoped", async () => {
        const admin = createRlsClient(claims({ role: "ADMIN" }));
        const nobody = createRlsClient(claims({ role: "EMPLOYEE" }));
        const adminRows = await admin.$queryRawUnsafe<any[]>(
            `SELECT "projectId" FROM "pmg_projects" WHERE "projectId" LIKE 'RLSTEST-%'`
        );
        const nobodyRows = await nobody.$queryRawUnsafe<any[]>(
            `SELECT "projectId" FROM "pmg_projects" WHERE "projectId" LIKE 'RLSTEST-%'`
        );
        expect(adminRows).toHaveLength(2);
        expect(nobodyRows).toHaveLength(0);
    });

    it("writes are subject to RLS too (INSERT visible only under matching claims)", async () => {
        const admin = createRlsClient(claims({ role: "ADMIN" }));
        // ADMIN policy is SELECT-only here, and there is no INSERT policy, so
        // erp_app cannot insert at all -> RLS rejects the write.
        await expect(
            admin.pmgProject.create({
                data: { id: "rlst-blocked", srNo: 9999, projectId: "RLSTEST-9999", projectName: "nope" },
            })
        ).rejects.toThrow();
    });
});
