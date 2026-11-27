/**
 * Exit module, end to end: HR opens an exit case for a person, saves all five forms (checklist, handover, no dues,
 * settlement, exit interview), reads them back, and the access rules hold: only the settlement module sees or changes the
 * settlement, only the no-dues module sees or changes no dues, and the settlement amount is told only to the people who hold it.
 * The exit case it creates is removed.
 *
 *   BASE=http://127.0.0.1:5015 PASSWORD=123456 EMPNO=EMP008 node scripts/e2e-exit.js
 *
 * Use only against a COPY of the database. Needs `docker compose` to tidy the database.
 */
const { execSync } = require("child_process");
const BASE = process.env.BASE || "http://127.0.0.1:5015";
const PASSWORD = process.env.PASSWORD || "123456";
const EMPNO = process.env.EMPNO || "EMP008";
const DB = process.env.DB || "global_erp_real";
let pass = 0, fail = 0;
const ok = (cond, label, extra = "") => { if (cond) { pass++; console.log(`  ok   ${label}`); } else { fail++; console.log(`  FAIL ${label} ${extra}`); } };
const sql = (q) => execSync(`docker compose exec -T postgres psql -U postgres -d ${DB} -Atc "${q.replace(/"/g, '\\"')}"`, { encoding: "utf8" }).trim();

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

(async () => {
  const dipali = await login("dipalidongare@erp.local");   // finance: holds settlement
  const manisha = await login("manishasujay@erp.local");   // HR: no settlement
  const prasad = await login("prasadchalake@erp.local");   // ordinary employee
  const name = sql(`select name from "Employee" where "EMPNO"='${EMPNO}'`);
  const since = sql("select now()");
  try {
    console.log(`\n== HR opens an exit case for ${name} and saves each form`);
    let r = await manisha("PUT", `/exit/case/${EMPNO}`, {
      employeeName: name, lastWorkingDay: "2026-12-31", reason: "Resignation",
      checklist: { items: [{ label: "Resignation accepted", done: true }] },
      handover: { notes: "handed over drawings" },
      exitInterview: { reasonForLeaving: "Better opportunity", wouldRecommend: "Yes" },
    });
    ok(r.status === 200, "HR saves the case with checklist, handover and exit interview", `${r.status} ${JSON.stringify(r.json)?.slice(0, 120)}`);
    r = await manisha("GET", `/exit/case/${EMPNO}`);
    ok(r.status === 200 && r.json?.data?.checklist?.items?.[0]?.done === true, "the checklist reads back with all its detail");
    ok(r.json?.data?.handover?.notes === "handed over drawings", "the handover reads back");
    ok(r.json?.data?.exitInterview?.reasonForLeaving === "Better opportunity", "the exit interview reads back");
    ok(r.json?.data?.lastWorkingDay === "2026-12-31" && r.json?.data?.reason === "Resignation", "the case header reads back");

    console.log("\n== no dues: held by its own module");
    r = await manisha("PUT", `/exit/case/${EMPNO}`, { noDues: { departments: { Stores: { status: "Clear", remarks: "ok" } } } });
    r = await manisha("GET", `/exit/case/${EMPNO}`);
    const mHolds = await manisha("GET", "/access/me");
    const hasNd = !!mHolds.json?.modules?.exit_nodues;
    ok(hasNd ? r.json?.data?.noDues?.departments?.Stores?.status === "Clear" : r.json?.data?.noDues === undefined, hasNd ? "HR (holds no dues) saves and reads it back" : "HR (no no-dues module) neither saves nor sees it");

    console.log("\n== settlement: money, finance only");
    r = await manisha("PUT", `/exit/case/${EMPNO}`, { settlement: { netPayable: 99999 } });
    const asHr = await manisha("GET", `/exit/case/${EMPNO}`);
    ok(asHr.json?.data?.settlement === undefined, "HR does not see the settlement");
    const hrSuggest = await manisha("GET", `/exit/case/${EMPNO}/settlement-suggestion`);
    ok(hrSuggest.status === 403, "HR is refused the settlement suggestion", String(hrSuggest.status));
    ok((await dipali("GET", `/exit/case/${EMPNO}`)).json?.data?.settlement == null, "HR's attempt to write a settlement was ignored");
    r = await dipali("PUT", `/exit/case/${EMPNO}`, { settlement: { netPayable: 12345, modeOfPayment: "Bank transfer" } });
    ok(r.status === 200, "finance saves the settlement", String(r.status));
    const asFin = await dipali("GET", `/exit/case/${EMPNO}`);
    ok(asFin.json?.data?.settlement?.netPayable === 12345, "finance reads it back");
    ok((await manisha("GET", `/exit/case/${EMPNO}`)).json?.data?.settlement === undefined, "HR still does not see it");
    const note = sql(`select count(*) from hr_notifications n join "User" u on u.employee_id=n.recipient_employee_id where n.created_at > '${since}'::timestamp and n.body like '%12345%' and u.email='manishasujay@erp.local'`);
    ok(Number(note) === 0, "HR is not sent the settlement amount in a notification", `count ${note}`);

    console.log("\n== a person with no exit module");
    ok((await prasad("GET", `/exit/case/${EMPNO}`)).status === 403, "an ordinary employee cannot open an exit case");
    ok((await prasad("PUT", `/exit/case/${EMPNO}`, { reason: "x" })).status === 403, "an ordinary employee cannot change one");
    const list = await manisha("GET", "/exit/cases");
    ok(list.status === 200 && (list.json?.data ?? []).some((c) => c.employeeId === EMPNO), "the exit overview lists the case");
  } finally {
    try { sql(`delete from exit_cases where "employeeId"='${EMPNO}'`); } catch (e) { console.log("  cleanup:", String(e.message).split("\n")[0]); }
    sql(`delete from hr_notifications where created_at > '${since}'::timestamp and type='exit_clearance' and related_entity_id='${EMPNO}'`);
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
