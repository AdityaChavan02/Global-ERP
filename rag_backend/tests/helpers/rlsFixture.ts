import { readFileSync } from "fs";
import { join } from "path";
import { Client } from "pg";

/**
 * Shared RLS test fixture. The generated policy SQL is applied to the one
 * shared test database; these helpers keep test files from stepping on each
 * other regardless of run order or a mid-run crash.
 */

const GEN_DIR = join(__dirname, "..", "..", "prisma", "rls", "generated");

const PMG_CLUSTER_TABLES = [
  "pmg_projects", "pmg_project_access", "pmg_project_assignments", "pmg_scrum_tasks",
  "pmg_premortems", "pmg_www_items", "pmg_deliverables", "pmg_hod_weekly_updates",
  "pmg_delivery_head_remarks", "pmg_billing_collection_entries",
  "pmg_billing_collection_months", "project_finance_records", "data_flags", "travel_claims",
];

async function withPg<T>(fn: (c: Client) => Promise<T>): Promise<T> {
  const c = new Client({ connectionString: process.env.TEST_DATABASE_URL });
  await c.connect();
  try { return await fn(c); } finally { await c.end(); }
}

/** Drop every policy and disable RLS on the project-cluster tables. */
export async function resetPmgRls(): Promise<void> {
  await withPg(async (c) => {
    for (const t of PMG_CLUSTER_TABLES) {
      const { rows } = await c.query(
        `SELECT policyname FROM pg_policies WHERE schemaname='public' AND tablename=$1`, [t]
      );
      for (const r of rows) await c.query(`DROP POLICY IF EXISTS "${r.policyname}" ON "${t}"`);
      await c.query(`ALTER TABLE "${t}" DISABLE ROW LEVEL SECURITY`);
    }
  });
}

/** Apply generated helpers + the given cluster file's UP section. */
export async function applyGenerated(file: string): Promise<void> {
  const sql = readFileSync(join(GEN_DIR, file), "utf8").split("/* =")[0];
  await withPg((c) => c.query(sql));
}

/** Full clean setup for the project cluster: reset, then apply helpers + 01. */
export async function setupProjectClusterRls(): Promise<void> {
  await resetPmgRls();
  await applyGenerated("00_helpers.sql");
  await applyGenerated("01_project.sql");
}
