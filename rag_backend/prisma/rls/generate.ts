/**
 * RLS policy generator. Reads config.ts, emits one SQL file per cluster
 * plus a helpers file, into prisma/rls/generated/. Nothing is applied to a
 * database here.
 *
 *   npx ts-node prisma/rls/generate.ts            # generate + validate
 *   npx ts-node prisma/rls/generate.ts --check    # validate only, non-zero on drift
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "fs";
import { join } from "path";
import { RULES, TableRule } from "./config";

const HERE = __dirname;
const OUT = join(HERE, "generated");
const byTable = new Map(RULES.map((r) => [r.table, r]));

// -- physical table names from schema.prisma (@@map, or the model name) ----
function schemaTables(): string[] {
  const schema = readFileSync(join(HERE, "..", "schema.prisma"), "utf8");
  const names: string[] = [];
  const lines = schema.split("\n");
  let cur: string | null = null;
  for (const line of lines) {
    const open = line.match(/^model\s+(\w+)\s*\{/);
    if (open) { cur = open[1]; continue; }
    if (cur) {
      const mapped = line.match(/@@map\("([^"]+)"\)/);
      if (mapped) { names.push(mapped[1]); cur = null; continue; }
      if (line.trim() === "}") { names.push(cur); cur = null; }
    }
  }
  // _prisma_migrations is Prisma-internal: only the migration role (which
  // bypasses RLS) ever touches it, so it is intentionally left out of the
  // policy set.
  return names;
}

// -- SELECT visibility expression for a rule ------------------------------
function selectExpr(r: TableRule): string {
  if (r.raw?.select) return r.raw.select;
  if (r.parent) return parentExpr(r, "select");
  switch (r.category) {
    case "PROJECT": return `rls.project_visible(${r.projectCol})`;
    case "PROJECT_FINANCIAL": return `rls.project_visible(${r.projectCol}, 'Financials')`;
    case "EMPLOYEE": return `${r.empCol} = rls.empno() OR rls.is_hr()`;
    case "DOMAIN": return `rls.dept() = '${r.dept}' OR rls.is_admin()`;
    case "REFERENCE": return r.readAllAuth ? `rls.is_authenticated()` : `rls.is_admin()`;
    case "SYSTEM": return `rls.is_admin()`;
  }
}

// -- write (INSERT/UPDATE/DELETE) expression for a rule -------------------
function writeExpr(r: TableRule): string | null {
  if (r.write === "NONE") return null;
  switch (r.write) {
    case "HR": return `rls.is_hr()`;
    case "ADMIN": return `rls.is_admin()`;
    case "ADMIN_DEPT": return `rls.is_admin_dept() OR rls.is_admin()`;
    case "PMG": return `rls.is_pmg() OR rls.is_admin()`;
    case "DEPT": return `rls.dept() = '${r.dept}' OR rls.is_admin()`;
    case "AUTH": return `rls.is_authenticated()`;
    case "OWNER": return selectExpr(r);
    case "PROJECT_EDIT":
      return r.parent ? parentExpr(r, "edit") : `rls.project_editable(${r.projectCol})`;
    case "PROJECT_FIN_EDIT":
      return r.parent ? parentExpr(r, "finEdit") : `rls.project_financial_editable(${r.projectCol})`;
    default: return null;
  }
}

// -- child table: EXISTS() over the parent row --------------------------
function parentExpr(r: TableRule, mode: "select" | "edit" | "finEdit"): string {
  const p = r.parent!;
  const pr = byTable.get(p.table);
  if (!pr) throw new Error(`${r.table}: parent ${p.table} has no rule`);
  const self = `"${r.table}"`;
  let cond: string;
  if (pr.category === "PROJECT" || pr.category === "PROJECT_FINANCIAL") {
    const col = pr.projectCol ?? "project_id";
    if (mode === "finEdit") cond = `rls.project_financial_editable(pp.${col})`;
    else if (mode === "edit") cond = `rls.project_editable(pp.${col})`;
    else {
      const lvl = p.minLevel ?? (pr.category === "PROJECT_FINANCIAL" ? "Financials" : "Basic");
      cond = `rls.project_visible(pp.${col}, '${lvl}')`;
    }
  } else {
    // rebind the parent's own SELECT expr onto alias pp
    cond = selectExpr(pr).replace(new RegExp(`"${pr.table}"\\.`, "g"), "pp.");
    if (mode === "edit") {
      const w = writeExpr(pr);
      if (w) cond = w.replace(new RegExp(`"${pr.table}"\\.`, "g"), "pp.");
    }
  }
  return `EXISTS (SELECT 1 FROM "${p.table}" pp WHERE pp.${p.parentKey} = ${self}.${p.localKey} AND (${cond}))`;
}

function policiesFor(r: TableRule): string {
  const t = `"${r.table}"`;
  const out: string[] = [`ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY;`];
  if (r.rlsOnly) {
    out.push(`-- deny-all: RLS on, no policy (only a BYPASSRLS role touches this)`);
    return out.join("\n");
  }
  // DROP-then-CREATE so the UP section is idempotent (re-runnable).
  const pol = (kind: string, clause: string) => {
    out.push(`DROP POLICY IF EXISTS "${r.table}_${kind}" ON ${t};`);
    out.push(`CREATE POLICY "${r.table}_${kind}" ON ${t} ${clause}`);
  };

  pol("select", `FOR SELECT USING (${selectExpr(r)});`);

  const ins = r.raw?.insert ?? writeExpr(r);
  if (ins) {
    const self = r.selfInsert ? ` OR ${r.empCol} = rls.empno()` : "";
    pol("insert", `FOR INSERT WITH CHECK (${ins}${self});`);
  }
  if (!r.immutable) {
    const upd = r.raw?.update ?? writeExpr(r);
    if (upd) {
      const self = r.selfUpdate ? ` OR ${r.empCol} = rls.empno()` : "";
      pol("update", `FOR UPDATE USING (${upd}${self}) WITH CHECK (${upd}${self});`);
    }
    const del = r.raw?.delete ?? writeExpr(r);
    if (del) pol("delete", `FOR DELETE USING (${del});`);
  }
  return out.join("\n");
}

function dropFor(r: TableRule): string {
  const t = `"${r.table}"`;
  return [
    `DROP POLICY IF EXISTS "${r.table}_select" ON ${t};`,
    `DROP POLICY IF EXISTS "${r.table}_insert" ON ${t};`,
    `DROP POLICY IF EXISTS "${r.table}_update" ON ${t};`,
    `DROP POLICY IF EXISTS "${r.table}_delete" ON ${t};`,
    `ALTER TABLE ${t} DISABLE ROW LEVEL SECURITY;`,
  ].join("\n");
}

function validate(): string[] {
  const errs: string[] = [];
  const physical = schemaTables();
  const physSet = new Set(physical);
  if (physical.length !== physSet.size) errs.push(`schema.prisma parsed ${physical.length} tables but ${physSet.size} distinct -- parser bug`);
  const seen = new Set<string>();
  for (const r of RULES) {
    if (seen.has(r.table)) errs.push(`duplicate rule: ${r.table}`);
    seen.add(r.table);
    if (!physSet.has(r.table)) errs.push(`rule for unknown table: ${r.table}`);
    if ((r.category === "PROJECT" || r.category === "PROJECT_FINANCIAL") && !r.projectCol && !r.parent && !r.raw?.select && !r.rlsOnly)
      errs.push(`${r.table}: PROJECT rule needs projectCol | parent | raw.select`);
    if (r.category === "EMPLOYEE" && !r.empCol && !r.parent && !r.raw?.select)
      errs.push(`${r.table}: EMPLOYEE rule needs empCol | parent | raw.select`);
    if ((r.selfInsert || r.selfUpdate) && !r.empCol) errs.push(`${r.table}: selfInsert/selfUpdate needs empCol`);
    if (r.parent) {
      const pr = RULES.find((x) => x.table === r.parent!.table);
      if (pr?.parent && !pr.raw?.select) {
        errs.push(`${r.table}: parent ${r.parent.table} itself has a parent -- the generator's single alias would collide; give ${r.table} a raw.select`);
      }
    }
  }
  for (const p of physSet) if (!seen.has(p)) errs.push(`no rule for table: ${p}`);
  return errs;
}

const errs = validate();
if (errs.length) {
  console.error(`RLS config invalid (${errs.length}):`);
  errs.forEach((e) => console.error("  - " + e));
  process.exit(1);
}
console.log(`config valid: ${RULES.length} rules == ${schemaTables().length} schema tables`);
if (process.argv.includes("--check")) process.exit(0);

if (!existsSync(OUT)) mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, "00_helpers.sql"), readFileSync(join(HERE, "helpers.sql"), "utf8"));

const NAMES: Record<number, string> = { 1: "project", 2: "employee", 3: "domain", 4: "reference_system" };
for (const cl of [1, 2, 3, 4]) {
  const rules = RULES.filter((r) => r.cluster === cl);
  const body = [
    `-- GENERATED by prisma/rls/generate.ts -- do not edit by hand.`,
    `-- Cluster ${cl} (${NAMES[cl]}): ${rules.length} tables. Apply after 00_helpers.sql.`,
    ``,
    `-- ============================ UP ============================`,
    ...rules.map((r) => `\n-- ${r.table}  [${r.category}${r.note ? "  //  " + r.note : ""}]\n${policiesFor(r)}`),
    ``,
    `/* =========================== DOWN ===========================`,
    ...rules.map(dropFor),
    `*/`,
    ``,
  ].join("\n");
  writeFileSync(join(OUT, `${String(cl).padStart(2, "0")}_${NAMES[cl]}.sql`), body);
}
console.log(`wrote ${OUT}/00_helpers.sql + 4 cluster files`);
