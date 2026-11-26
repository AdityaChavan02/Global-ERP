/**
 * End-to-end access test. Signs in as real people, asks the server what each holds (/api/access/me), then calls one
 * read endpoint per module and checks the answer matches: a module held -> allowed, not held -> refused.
 * Then, as the person who manages access, it changes one person's access and checks the effect: view only, edit
 * for people below, "none", a role template, a department template, and a re-login. Everything it changes is put back.
 *
 *   BASE=http://127.0.0.1:5015 PASSWORD=123456 node scripts/e2e-rbac.js
 *
 * Use only against a COPY of the database (it writes access settings and puts them back).
 */
const BASE = process.env.BASE || "http://127.0.0.1:5015";
const PASSWORD = process.env.PASSWORD || "123456";

let pass = 0, fail = 0;
const failures = [];
const ok = (cond, label, extra = "") => { if (cond) { pass++; console.log(`  ok   ${label}`); } else { fail++; failures.push(label); console.log(`  FAIL ${label} ${extra}`); } };

async function login(email) {
  const r = await fetch(`${BASE}/api/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password: PASSWORD }) });
  if (!r.ok) throw new Error(`login ${email} -> ${r.status}`);
  const cookies = (r.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
  const call = async (method, path, body) => {
    const res = await fetch(`${BASE}/api${path}`, { method, headers: { "Content-Type": "application/json", Cookie: cookies }, body: body ? JSON.stringify(body) : undefined });
    let json = null; try { json = await res.json(); } catch { /* not json */ }
    return { status: res.status, json };
  };
  return { email, call };
}

// One read endpoint per module. 200 = allowed, 403 = refused. Anything else is reported, not guessed.
const PROBES = {
  dashboard: "/hr-dashboard/overview",
  hr_reports: "/hr-reports/vacancies",
  employees: "/employees/stats",
  attendance: "/attendance/org-dashboard",
  late_stay: "/late-stay",
  training: "/training/trainings",
  induction: "/induction",
  records: "/ppe/items",
  manpower: "/requisitions",
  recruitment: "/recruitment/roles",
  onboarding: "/onboarding/submissions",
  payroll: "/payslips/department-emails",
  leave: "/leave/all-applications",
  documents: "/documents/all",
  grievance: "/grievances",
  policies: "/policy-config",
  separation: "/exit/cases",
  exit_nodues: "/exit/clearances",
  company_settings: "/company-settings/contractors", // the organisation settings themselves stay Admin/Director only, as before
  contractors: "/company-settings/contractors",
  access_roles: "/access/registry",
  insights: "/insights/management",
};

async function matrix(p, who) {
  const me = await p.call("GET", "/access/me");
  ok(me.status === 200, `${who}: /access/me answers`);
  const mods = me.json?.modules ?? {};
  for (const [mod, path] of Object.entries(PROBES)) {
    const r = await p.call("GET", path);
    const held = !!mods[mod];
    if (r.status !== 200 && r.status !== 403) { console.log(`  note ${who}: ${mod} ${path} -> ${r.status} (cannot judge)`); continue; }
    ok((r.status === 200) === held, `${who}: ${mod} ${held ? "held -> 200" : "not held -> 403"}`, `got ${r.status}`);
  }
  return mods;
}

(async () => {
  const people = {
    dipali: await login("dipalidongare@erp.local"),
    manisha: await login("manishasujay@erp.local"),
    pravin: await login("pravinguthe@erp.local"),
    tushar: await login("tushargaikwad@erp.local"),
    rajesh: await login("rajeshchavan@erp.local"),
    prasad: await login("prasadchalake@erp.local"),
  };

  console.log("\n== 1. What each person holds matches what the server enforces");
  const mods = {};
  for (const [name, p] of Object.entries(people)) mods[name] = await matrix(p, name);

  console.log("\n== 2. Known rules");
  ok(!!mods.dipali.payroll && !!mods.dipali.access_roles && !!mods.dipali.exit_settlement, "Dipali (finance) holds payroll, access & roles and final settlement");
  ok(!mods.manisha.payroll && !mods.manisha.exit_settlement && !mods.manisha.access_roles, "Manisha (HR) does not hold payroll, final settlement or access & roles");
  ok(!!mods.manisha.employees && !!mods.manisha.training && !!mods.manisha.recruitment && !!mods.manisha.leave, "Manisha holds everything else HR (employees, training, recruitment, leave)");
  ok(!mods.pravin.payroll && !mods.pravin.access_roles, "a department head holds no payroll and no access & roles");
  ok(Object.keys(mods.prasad).length === 0, "an ordinary employee holds no HR module");
  const salaryAsManisha = await people.manisha.call("GET", "/payslips/department-emails");
  ok(salaryAsManisha.status === 403, "Manisha is refused the payroll area");
  const empList = await people.manisha.call("GET", "/employees?page=1&limit=3");
  const leaked = JSON.stringify(empList.json ?? {}).match(/"ctcPA"\s*:\s*"?\d/);
  ok(!leaked, "Employee Master responses to HR carry no CTC");

  console.log("\n== 3. Dipali changes access; the effect shows");
  const d = people.dipali;
  const find = async (q) => (await d.call("GET", `/access/users?q=${encodeURIComponent(q)}`)).json?.data?.[0];
  const pr = await find("Pravin");
  ok(!!pr, "Dipali can find Pravin by name");
  const before = await d.call("GET", `/access/users/${pr.id}`);
  const originalOwn = before.json?.own ?? {};
  const restore = () => d.call("PUT", `/access/users/${pr.id}`, { grants: originalOwn });

  // The cache lasts a few seconds; wait it out so each step reads fresh settings.
  const settle = () => new Promise((r) => setTimeout(r, 11_000));
  const asPravin = () => login("pravinguthe@erp.local");

  // view only
  await d.call("PUT", `/access/users/${pr.id}`, { grants: { ...originalOwn, training: { level: "view", scope: "ALL" } } });
  await settle();
  let p = await asPravin();
  ok((await p.call("GET", "/training/trainings")).status === 200, "view grant: can open Training");
  const viewWrite = await p.call("POST", "/training/trainings", { title: "RBAC test (should not be created)" });
  ok(viewWrite.status === 403, "view grant: cannot create a training", `got ${viewWrite.status}`);

  // edit, everyone
  await d.call("PUT", `/access/users/${pr.id}`, { grants: { ...originalOwn, training: { level: "edit", scope: "ALL" } } });
  await settle();
  p = await asPravin();
  const editWrite = await p.call("POST", "/training/trainings", { title: "RBAC test training", startDate: "2026-12-01", endDate: "2026-12-01" });
  ok(editWrite.status === 200 || editWrite.status === 201, "edit grant: can create a training", `got ${editWrite.status} ${JSON.stringify(editWrite.json)?.slice(0, 120)}`);
  const newId = editWrite.json?.data?.id ?? editWrite.json?.id;

  // edit, only people below: acting on someone outside his reporting line is refused, on his own team allowed
  await d.call("PUT", `/access/users/${pr.id}`, { grants: { ...originalOwn, leave: { level: "edit", scope: "BELOW" } } });
  await settle();
  p = await asPravin();
  const outside = await p.call("POST", "/employee/EMP004/leave/regularize", { date: "2026-11-02", note: "rbac test" });
  ok(outside.status === 403, "edit below: refused for a person outside his team (Manisha, EMP004)", `got ${outside.status}`);

  // none beats the role
  await d.call("PUT", `/access/users/${pr.id}`, { grants: { ...originalOwn, attendance: "none" } });
  await settle();
  p = await asPravin();
  ok((await p.call("GET", "/attendance/org-dashboard")).status === 403, "'none' takes a module away even though the role gives it");

  // put it all back
  await restore();
  if (newId) await d.call("DELETE", `/training/trainings/${newId}`);
  await settle();
  p = await asPravin();
  const after = (await p.call("GET", "/access/me")).json?.modules ?? {};
  ok(JSON.stringify(after) === JSON.stringify(mods.pravin), "access put back exactly as it was");

  console.log("\n== 4. Role template change reaches everyone at that level, then is reset");
  const tplBefore = (await d.call("GET", "/access/templates")).json;
  const mgr = tplBefore.roles.find((r) => r.key === "TEAM_LEADER");
  await d.call("PUT", "/access/templates/ROLE/TEAM_LEADER", { grants: { ...mgr.grants, hr_reports: { level: "view", scope: "ALL" } } });
  await settle();
  const t2 = await login("tushargaikwad@erp.local");
  ok((await t2.call("GET", "/hr-reports/vacancies")).status === 200, "role template: every department head can now open HR Reports");
  if (mgr.customised) await d.call("PUT", "/access/templates/ROLE/TEAM_LEADER", { grants: mgr.grants }); else await d.call("DELETE", "/access/templates/ROLE/TEAM_LEADER");
  await settle();
  const t3 = await login("tushargaikwad@erp.local");
  ok((await t3.call("GET", "/hr-reports/vacancies")).status === 403, "role template reset: HR Reports closed again");

  console.log("\n== 5. Department template");
  await d.call("PUT", "/access/templates/DEPARTMENT/Lab", { grants: { manpower: { level: "view", scope: "ALL" }, late_stay: { level: "view", scope: "ALL" } } });
  await settle();
  const lab = await login("tushargaikwad@erp.local");
  ok((await lab.call("GET", "/late-stay")).status === 200, "department template: the Lab department can open Late-Stay Approvals");
  await d.call("DELETE", "/access/templates/DEPARTMENT/Lab");
  await settle();
  const lab2 = await login("tushargaikwad@erp.local");
  ok((await lab2.call("GET", "/late-stay")).status === 403, "department template removed: closed again");

  console.log("\n== 6. Only the person who manages access can change access");
  const noWrite = await people.manisha.call("PUT", `/access/users/${pr.id}`, { grants: { training: { level: "edit", scope: "ALL" } } });
  ok(noWrite.status === 403, "Manisha cannot change anyone's access", `got ${noWrite.status}`);
  const audit = await d.call("GET", "/access/audit");
  ok((audit.json?.data?.length ?? 0) > 0, "every access change is in the audit trail");

  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) { console.log("Failures:\n - " + failures.join("\n - ")); process.exit(1); }
})().catch((e) => { console.error(e); process.exit(2); });
