import { PrismaClient } from "@prisma/client";

/**
 * Test-only Prisma client. Deliberately requires TEST_DATABASE_URL to be
 * set explicitly and NEVER falls back to the default DATABASE_URL (which,
 * in this project's .env, points at the production Supabase instance) —
 * an integration test suite must be structurally incapable of touching
 * production data, not just "usually" pointed at a scratch database.
 */
const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (!testDatabaseUrl) {
    throw new Error(
        "TEST_DATABASE_URL is not set. Refusing to run HRMS integration tests without an " +
        "explicit, isolated test database (never falls back to DATABASE_URL from .env)."
    );
}
if (testDatabaseUrl.includes("supabase.com")) {
    throw new Error("TEST_DATABASE_URL points at Supabase — refusing to run tests against what looks like production infrastructure.");
}

export const testPrisma = new PrismaClient({
    datasources: { db: { url: testDatabaseUrl } },
});

let counter = 0;
/** Deterministic-but-unique EMPNO generator so parallel test files (if ever
 * run in parallel) and repeated runs never collide on the primary key. */
export function testEmpno(label: string): string {
    counter += 1;
    return `TEST-${label}-${Date.now()}-${counter}`;
}

export async function cleanupTestEmployees(prefix = "TEST-") {
    await testPrisma.notification.deleteMany({ where: { recipientEmployeeId: { startsWith: prefix } } });
    await testPrisma.employee.deleteMany({ where: { EMPNO: { startsWith: prefix } } });
}
