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

const base = protect(new PrismaClient());

// People who sign in but are not staff (policy "hr.hidden_empnos"): left out of every list of employees and payslips.
// Asking for the person by their own number (sign-in, their own profile) still finds them.
let hidden: { at: number; list: string[] } = { at: 0, list: [] };
export async function hiddenEmpnos(): Promise<string[]> {
  if (Date.now() - hidden.at < 60_000) return hidden.list;
  try {
    const rows = await base.$queryRaw<{ value: unknown }[]>`select value from hr_policy_config where key = 'hr.hidden_empnos' limit 1`;
    const raw = rows[0]?.value;
    const v = typeof raw === "string" ? JSON.parse(raw) : raw;
    hidden = { at: Date.now(), list: Array.isArray(v) ? v.map(String) : [] };
  } catch {
    hidden = { at: Date.now(), list: [] };
  }
  return hidden.list;
}

const unlisted = (field: "EMPNO" | "empNo") => async ({ args, query }: { args: any; query: (a: any) => Promise<unknown> }) => {
  const asked = args?.where?.[field];
  const byNumber = typeof asked === "string" || asked?.in !== undefined || asked?.equals !== undefined;
  const list = byNumber ? [] : await hiddenEmpnos();
  return query(list.length ? { ...args, where: { AND: [args?.where ?? {}, { [field]: { notIn: list } }] } } : args);
};

const prisma = base.$extends({
  query: {
    employee: { findMany: unlisted("EMPNO"), count: unlisted("EMPNO") },
    payslip: { findMany: unlisted("empNo") },
  },
}) as unknown as PrismaClient;

(async () => {
  try {
    await prisma.$executeRawUnsafe('CREATE EXTENSION IF NOT EXISTS pg_trgm;');
  } catch (error) {
    console.error('[Prisma] Failed to initialize pg_trgm extension:', error);
  }
})();

export default prisma;