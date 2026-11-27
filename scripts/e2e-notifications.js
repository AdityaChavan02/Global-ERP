/**
 * Who is told what. Runs real actions through the API and reads the notifications table:
 *   - a department head raises a manpower requisition       -> HR is told; nobody outside HR is
 *   - an employee raises an issue                           -> HR is told; the employee is not told about their own issue
 *   - HR assigns a training to a person                     -> that person is told, and only them
 * and then removes what it created.
 *
 *   BASE=http://127.0.0.1:5015 PASSWORD=123456 node scripts/e2e-notifications.js
 *
 * Use only against a COPY of the database. Needs `docker compose` to read and tidy the database.
 */
const { execSync } = require("child_process");
const BASE = process.env.BASE || "http://127.0.0.1:5015";
const PASSWORD = process.env.PASSWORD || "123456";
const DB = process.env.DB || "global_erp_real";
let pass = 0, fail = 0;
const ok = (cond, label, extra = "") => { if (cond) { pass++; console.log(`  ok   ${label}`); } else { fail++; console.log(`  FAIL ${label} ${extra}`); } };
const sql = (q) => execSync(`docker compose exec -T postgres psql -U postgres -d ${DB} -Atc "${q.replace(/"/g, '\\"')}"`, { encoding: "utf8" }).trim();
const rows = (q) => sql(q).split("\n").filter(Boolean).map((l) => l.split("|"));

async function login(email) {
  const r = await fetch(`${BASE}/api/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password: PASSWORD }) });
  if (!r.ok) throw new Error(`login ${email} -> ${r.status}`);
  const cookies = (r.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
  return async (method, path, body) => {
    const res = await fetch(`${BASE}/api${path}`, { method, headers: { "Content-Type": "application/json", Cookie: cookies }, body: body ? JSON.stringify(body) : undefined });
    let json = null; try { json = await res.json(); } catch { /* none */ }
    return { status: res.status, json };
  };
}
const name = (empNo) => sql(`select name from "Employee" where "EMPNO"='${empNo}'`);
const told = (type, since) => rows(`select recipient_employee_id from hr_notifications where type='${type}' and created_at > '${since}'::timestamp`).map((r) => r[0]);
// HR here = the people the access settings give HR work to, who have an employee record (a shared login has none).
const hrPeople = () => new Set(rows(`select distinct u.employee_id from "User" u join "Employee" e on e."EMPNO"=u.employee_id where (u.role='HR' or u.department_id='dept-hr') and e.status <> 'EXITED'`).map((r) => r[0]));

(async () => {
  const cleanup = [];
  const hr = hrPeople();
  console.log(`people HR logic treats as HR: ${[...hr].map((e) => `${e} ${name(e)}`).join(", ")}`);
  try {
    // 1. requisition
    console.log("\n== a department head raises a requisition");
    const pravin = await login("pravinguthe@erp.local");
    let since = sql("select now()");
    let r = await pravin("POST", "/requisitions", { designation: "Notification Test Operator", vacancies: 1, reason: "NEW_POSITION" });
    const reqId = r.json?.data?.id ?? r.json?.requisition?.id ?? r.json?.id;
    ok(r.status === 201 || r.status === 200, "the head raises it", `${r.status} ${JSON.stringify(r.json)?.slice(0, 120)}`);
    if (reqId) cleanup.push(`delete from hr_manpower_requisitions where id='${reqId}'`);
    const got = new Set(told("requisition_pending", since));
    ok([...hr].every((e) => got.has(e)), "every HR person is told", `told: ${[...got].join(",")}`);
    ok([...got].every((e) => hr.has(e)), "nobody outside HR is told", `told: ${[...got].join(",")}`);

    // 2. issue
    console.log("\n== an employee raises an issue");
    const prasad = await login("prasadchalake@erp.local");
    since = sql("select now()");
    r = await prasad("POST", "/grievances", { subject: "Notification test issue", description: "please ignore", category: "OTHER" });
    const gId = r.json?.data?.id ?? r.json?.grievance?.id;
    ok(r.status === 201 || r.status === 200, "the employee raises it", `${r.status} ${JSON.stringify(r.json)?.slice(0, 120)}`);
    if (gId) cleanup.push(`delete from hr_grievances where id='${gId}'`);
    const gtypes = rows(`select distinct type from hr_notifications where created_at > '${since}'::timestamp and (title ilike '%issue%' or title ilike '%grievance%')`).map((x) => x[0]);
    const gGot = new Set(rows(`select recipient_employee_id from hr_notifications where created_at > '${since}'::timestamp and (title ilike '%issue%' or title ilike '%grievance%')`).map((x) => x[0]));
    ok(gGot.size > 0, "someone is told about the issue", `types: ${gtypes.join(",")}`);
    ok([...hr].some((e) => gGot.has(e)), "HR is told");
    ok(!gGot.has("EMP008"), "the employee is not sent their own issue back");
    ok([...gGot].every((e) => hr.has(e)), "only HR is told", `told: ${[...gGot].join(",")}`);

    // 3. training
    console.log("\n== HR assigns a training to one person");
    const manisha = await login("manishasujay@erp.local");
    r = await manisha("POST", "/training/trainings", { title: "Notification test training", kind: "INTERNAL", startDate: "2026-12-10", endDate: "2026-12-10" });
    const tId = r.json?.training?.id;
    ok(r.status === 201 && !!tId, "HR creates the training", `${r.status} ${JSON.stringify(r.json)?.slice(0, 120)}`);
    if (tId) { cleanup.push(`delete from hr_training_assignments where training_id='${tId}'`); cleanup.push(`delete from hr_trainings where id='${tId}'`); }
    since = sql("select now()");
    r = await manisha("POST", `/training/trainings/${tId}/assign`, { scope: "PEOPLE", employeeIds: ["EMP008"] });
    ok(r.status === 200 || r.status === 201, "HR assigns it to Prasad", `${r.status} ${JSON.stringify(r.json)?.slice(0, 120)}`);
    const tGot = told("training_assigned", since);
    ok(tGot.includes("EMP008"), "Prasad is told");
    ok(tGot.every((e) => e === "EMP008"), "no one else is told", `told: ${tGot.join(",")}`);
    const mineN = await prasad("GET", "/notifications");
    ok(mineN.status === 200, "Prasad's notification list answers", String(mineN.status));
  } finally {
    for (const c of cleanup) { try { sql(c); } catch (e) { console.log("  cleanup:", String(e.message).split("\n")[0]); } }
    sql(`delete from hr_notifications where created_at > now() - interval '20 minutes' and (title ilike '%Notification test%' or title ilike '%Notification Test%' or body ilike '%Notification Test%' or body ilike '%Notification test%')`);
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
