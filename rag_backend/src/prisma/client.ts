import { protect } from "./fieldCrypto";
import { PrismaClient } from "@prisma/client";

// Every service/controller in this codebase imports this client, and it
// always reads DATABASE_URL from .env, which points at production Supabase.
// The HRMS test suite uses a separate `testPrisma` (tests/helpers/testDb.ts)
// for fixture setup, but service-layer code under test still goes through
// *this* client. If DATABASE_URL is ever unset, misconfigured, or leaks the
// production URL during a test run, this client must refuse to construct
// rather than silently query production. Vitest sets VITEST=true and
// NODE_ENV=test on every worker, so both are checked as an intentionally
// redundant pair of signals.
const isTestRun = process.env.VITEST === "true" || process.env.NODE_ENV === "test";
if (isTestRun) {
  const url = process.env.DATABASE_URL ?? "";
  if (!url || url.includes("supabase.com")) {
    throw new Error(
      "Refusing to construct the production Prisma client (src/prisma/client.ts) during a " +
      "test run. Service-layer code under test still goes through this client, not just " +
      "`testPrisma`. Set DATABASE_URL explicitly to the same isolated, non-Supabase database " +
      "as TEST_DATABASE_URL before running tests, e.g.:\n" +
      '  DATABASE_URL="postgresql://postgres:devpass@localhost:55432/hrms_dev" ' +
      'TEST_DATABASE_URL="postgresql://postgres:devpass@localhost:55432/hrms_dev" npx vitest run'
    );
  }
}

const prisma = protect(new PrismaClient());

(async () => {
  try {
    await prisma.$executeRawUnsafe('CREATE EXTENSION IF NOT EXISTS pg_trgm;');
  } catch (error) {
    console.error('[Prisma] Failed to initialize pg_trgm extension:', error);
  }
})();

export default prisma;