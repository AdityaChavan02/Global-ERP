/**
 * Access test, writes. For every module: with "view" access a change is refused (403); with "edit" access the same
 * change gets past the access check (any answer except 403: the empty body we send is allowed to fail as 400/404).
 * Also checks the Employee Master case end to end: edit access for everyone lists everyone and may change anyone.
 * Use only against a COPY of the database. Sets one test person's access and puts it back.
 *
 *   BASE=http://localhost:5273 BACKEND=clusterhr-dev-rag-backend-1 MOBILE=9000000002 PIN=582941 node scripts/e2e-access-writes.js
 */
const { execFileSync } = require("child_process");
const BASE = process.env.BASE || "http://localhost:5273";
const BACKEND = process.env.BACKEND || "clusterhr-dev-rag-backend-1";
const MOBILE = process.env.MOBILE || "9000000002";
const PIN = process.env.PIN || "582941";

const WRITES = {
  employees: ["PUT", "/employee/EMP004", {}],
  attendance: ["POST", "/attendance/team/EMP004/regularisation", {}],
  recruitment: ["POST", "/recruitment/roles", {}],
  onboarding: ["POST", "/employee/approve", {}],
  payroll: ["POST", "/employee/EMP004/salary-structure", {}],
  training: ["POST", "/training/trainings", {}],
  induction: ["POST", "/induction/start", {}],
  records: ["POST", "/ppe/items", {}],
  manpower: ["POST", "/requisitions/1/close", {}],
  performance: ["POST", "/appraisals/cycles", {}],
  salary_decisions: ["POST", "/salary-proposals", {}],
  assets: ["POST", "/asset-register/items", {}],
  contractors: ["POST", "/company-settings/contractors", {}],
  company_settings: ["POST", "/company-settings/departments", {}],
  policies: ["PUT", "/policy-config/zz_test", {}],
  separation: ["PUT", "/exit/case/EMP004", {}],
  documents: ["DELETE", "/hr-documents/zz", null],
  access_roles: ["PUT", "/access/users/999999", { grants: {} }],
  insights: ["POST", "/insights/nudge", {}],
  hr_reports: ["POST", "/hr-reports/letters/issue", {}],
  leave: ["POST", "/employee/EMP004/leave/regularize", {}],
};
const MODS = Object.keys(WRITES);
// Set by the owner's decision (2026-11-29): only the one person who runs the rules changes these, whatever access others hold.
const OWNER_ONLY = ["company_settings", "policies", "access_roles"];
// Changes that managers and department heads make through the approval chain, not through the module.
const CHAIN = ["attendance"];

const setAccess = (areaAccess) => {
  const js = `const p=require("/app/dist/prisma/client").default;(async()=>{const e=await p.employee.findFirst({where:{presentMobile:"${MOBILE}"}});const u=(await p.$queryRaw\`select user_id from login_mobiles where mobile='${MOBILE}'\`)[0];await p.user.update({where:{id:u.user_id},data:{areaAccess:${JSON.stringify(areaAccess)},accessPacks:[],grantsExpireAt:null}});process.exit(0)})().catch(e=>{console.error(e.message);process.exit(1)})`;
  execFileSync("docker", ["exec", BACKEND, "node", "-e", js], { stdio: "pipe" });
};
const readAccess = () => {
  const js = `const p=require("/app/dist/prisma/client").default;(async()=>{const u=(await p.$queryRaw\`select user_id from login_mobiles where mobile='${MOBILE}'\`)[0];const r=await p.user.findUnique({where:{id:u.user_id},select:{areaAccess:true}});console.log(JSON.stringify(r.areaAccess));process.exit(0)})()`;
  return JSON.parse(execFileSync("docker", ["exec", BACKEND, "node", "-e", js]).toString().trim() || "null");
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function client() {
  const r = await fetch(`${BASE}/api/pin/sign-in`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mobile: MOBILE, pin: PIN }) });
  const cookies = (r.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
  return async (method, path, body) => {
    const res = await fetch(`${BASE}/api${path}`, { method, headers: { "Content-Type": "application/json", Cookie: cookies }, body: body === null || method === "GET" ? undefined : JSON.stringify(body) });
    let json = null; try { json = await res.json(); } catch { /* */ }
    return { status: res.status, json };
  };
}
let pass = 0, fail = 0;
const ok = (c, l, x = "") => { c ? pass++ : fail++; console.log(`  ${c ? "ok  " : "FAIL"} ${l} ${c ? "" : x}`); };

(async () => {
  const original = readAccess();
  try {
    for (const [level, scope] of [["view", "ALL"], ["edit", "ALL"]]) {
      setAccess(Object.fromEntries(MODS.map((m) => [m, { level, scope }])));
      await wait(11_000);
      const call = await client();
      console.log(`\n== every module ${level} / everyone`);
      for (const m of MODS) {
        const [method, path, body] = WRITES[m];
        const r = await call(method, path, body);
        if (CHAIN.includes(m)) { console.log(`  note ${m}: approval-chain action, answered ${r.status}`); continue; }
        if (level === "view") ok(r.status === 403, `${m}: view access refuses a change`, `got ${r.status} ${JSON.stringify(r.json)?.slice(0, 90)}`);
        else if (OWNER_ONLY.includes(m)) ok(r.status === 403, `${m}: stays with the one person who runs the rules`, `got ${r.status}`);
        else ok(r.status !== 403, `${m}: edit access gets past the access check`, `got 403 ${JSON.stringify(r.json)?.slice(0, 90)}`);
      }
      if (level === "edit") {
        const me = await call("GET", "/access/me");
        ok(Object.keys(me.json?.modules ?? {}).length >= MODS.length - 2, "the server reports the held modules to the screen");
        const list = await call("GET", "/employees?limit=500");
        const rows = list.json?.data ?? list.json?.employees ?? [];
        ok(Array.isArray(rows) && rows.length > 10, "Employee Master lists the whole company", `got ${rows.length} rows, status ${list.status}`);
        const one = await call("GET", "/employee/EMP004");
        ok(one.status === 200, "can open anyone's full record", `got ${one.status}`);
      }
    }
  } finally {
    setAccess(original ?? {});
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
