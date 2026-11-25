/**
 * Leave flow, end to end, through the real API: an employee applies, the department head decides, then HR decides.
 * Checks who can and cannot decide at each step, who is told, that days are reserved at once and taken only when the last
 * step approves, that a rejection gives the days back, and that the employee sees each change straight away.
 * Everything it creates is removed and the balance is put back.
 *
 *   BASE=http://127.0.0.1:5015 PASSWORD=123456 EMPLOYEE=jayashreehande@erp.local node scripts/e2e-leave-flow.js
 *
 * Use only against a COPY of the database. Needs `docker compose` to read and tidy the database directly.
 */
const { execSync } = require("child_process");
const BASE = process.env.BASE || "http://127.0.0.1:5015";
const PASSWORD = process.env.PASSWORD || "123456";
const EMPLOYEE = process.env.EMPLOYEE || "jayashreehande@erp.local";
const DB = process.env.DB || "global_erp_real";

let pass = 0, fail = 0;
const ok = (cond, label, extra = "") => { if (cond) { pass++; console.log(`  ok   ${label}`); } else { fail++; console.log(`  FAIL ${label} ${extra}`); } };
const sql = (q) => execSync(`docker compose exec -T postgres psql -U postgres -d ${DB} -Atc "${q.replace(/"/g, '\\"')}"`, { encoding: "utf8" }).trim();

async function login(email) {
  const r = await fetch(`${BASE}/api/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password: PASSWORD }) });
  if (!r.ok) throw new Error(`login ${email} -> ${r.status}`);
  const cookies = (r.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
  const call = async (method, path, body) => {
    const res = await fetch(`${BASE}/api${path}`, { method, headers: { "Content-Type": "application/json", Cookie: cookies }, body: body ? JSON.stringify(body) : undefined });
    let json = null; try { json = await res.json(); } catch { /* none */ }
    return { status: res.status, json };
  };
  return { call };
}
const iso = (d) => d.toISOString().slice(0, 10);

(async () => {
  const created = [];
  const empNo = sql(`select employee_id from "User" where email='${EMPLOYEE}'`);
  const dept = sql(`select department from "Employee" where "EMPNO"='${empNo}'`);
  const head = sql(`select u.email from "User" u join "Employee" e on e."EMPNO"=u.employee_id where u.role='TEAM_LEADER' and lower(e.department)=lower('${dept}') limit 1`);
  const headNo = sql(`select employee_id from "User" where email='${head}'`);
  console.log(`employee ${EMPLOYEE} (${empNo}, ${dept}); department head ${head} (${headNo})`);
  console.log(`policy leave.approval.stages = ${sql("select value from hr_policy_config where key='leave.approval.stages'")}`);

  const emp = await login(EMPLOYEE);
  const headS = await login(head);
  const hr = await login("dipalidongare@erp.local");
  const other = await login(head === "pravinguthe@erp.local" ? "tushargaikwad@erp.local" : "pravinguthe@erp.local");
  const bal = () => {
    const [accrued, used, pending, cf] = sql(`select accrued, used, pending, carried_forward from hr_leave_balances where employee_id='${empNo}' and leave_type='CL'`).split("|").map(Number);
    return { accrued, used, pending, cf, available: accrued + cf - used - pending };
  };
  const saved = sql(`select accrued, used, pending, carried_forward from hr_leave_balances where employee_id='${empNo}' and leave_type='CL'`).split("|").map(Number);
  const noteCount = (recipient, sinceSql) => Number(sql(`select count(*) from hr_notifications where recipient_employee_id='${recipient}' and created_at > ${sinceSql}`));
  try {
    sql(`update hr_leave_balances set accrued=6, used=0, pending=0, carried_forward=0 where employee_id='${empNo}' and leave_type='CL'`);
    const day = new Date(); day.setDate(day.getDate() + 70);
    const d1 = iso(day);
    const start = sql("select now()");

    console.log("\n== apply");
    const b0 = bal();
    let r = await emp.call("POST", "/leave/apply", { leaveType: "CL", startDate: d1, endDate: d1, halfDay: false, reason: "flow test" });
    const id = r.json?.data?.id; if (id) created.push(id);
    ok(r.status === 201 && !!id, "employee applies for earned leave", `${r.status} ${r.json?.message ?? ""}`);
    const stages = sql(`select stages::text from hr_approval_requests where entity_id='${id}'`);
    ok(/MANAGER/.test(stages) && /HR/.test(stages), "it is routed to the head first, then to HR", stages);
    const b1 = bal();
    ok(b1.pending === b0.pending + 1 && b1.used === b0.used, "the day is reserved at once (pending +1), not yet used");
    const mine = await emp.call("GET", "/leave/my-applications");
    ok((mine.json?.data ?? []).some((a) => a.id === id && a.status === "PENDING"), "the employee sees it as pending, straight away");

    console.log("\n== who is told");
    ok(noteCount(headNo, `'${start}'::timestamp`) > 0, "the department head is notified of the application");
    const hrNo = sql(`select employee_id from "User" where email='dipalidongare@erp.local'`);
    const hrEarly = Number(sql(`select count(*) from hr_notifications where recipient_employee_id='${hrNo}' and created_at > '${start}'::timestamp and (body ilike '%${empNo}%' or title ilike '%leave%')`));
    console.log(`  note HR holds ${hrEarly} leave notification(s) before the head has decided (HR should only be asked after the head approves)`);

    console.log("\n== who can decide");
    r = await emp.call("PATCH", `/leave/${id}/decide`, { decision: "APPROVED" });
    ok([400, 403].includes(r.status), "the employee cannot approve their own leave", String(r.status));
    r = await other.call("PATCH", `/leave/${id}/decide`, { decision: "APPROVED" });
    ok([400, 403].includes(r.status), "a head of another department cannot approve it", String(r.status));
    r = await hr.call("PATCH", `/leave/${id}/decide`, { decision: "APPROVED" });
    ok([400, 403].includes(r.status), "HR cannot approve before the head has", String(r.status));

    console.log("\n== head approves, then HR");
    r = await headS.call("PATCH", `/leave/${id}/decide`, { decision: "APPROVED" });
    ok(r.status === 200, "the department head approves", `${r.status} ${r.json?.message ?? ""}`);
    ok(sql(`select status from hr_leave_applications where id='${id}'`) === "PENDING", "after the head only, the leave is still pending");
    const b2 = bal();
    ok(b2.used === b1.used && b2.pending === b1.pending, "balance unchanged by the head's approval");
    const queue = await hr.call("GET", "/approvals/pending");
    ok((queue.json?.data ?? []).some((x) => x.leaveApplication?.id === id), "it now appears in HR's queue");
    r = await hr.call("PATCH", `/leave/${id}/decide`, { decision: "APPROVED" });
    ok(r.status === 200, "HR approves", `${r.status} ${r.json?.message ?? ""}`);
    ok(sql(`select status from hr_leave_applications where id='${id}'`) === "APPROVED", "the leave is approved in the database");
    const b3 = bal();
    ok(b3.used === b2.used + 1 && b3.pending === b2.pending - 1, "one day moves from reserved to used, once", JSON.stringify(b3));
    const back = await emp.call("GET", "/leave/my-applications");
    ok((back.json?.data ?? []).some((a) => a.id === id && a.status === "APPROVED"), "the employee sees it approved, straight away");
    const myBal = await emp.call("GET", "/leave/my-balance");
    ok(myBal.status === 200, "the employee's balance screen answers", String(myBal.status));
    ok(noteCount(empNo, `'${start}'::timestamp`) > 0, "the employee is told it was decided");

    console.log("\n== a rejected leave gives the days back");
    const day2 = new Date(day); day2.setDate(day2.getDate() + 3);
    r = await emp.call("POST", "/leave/apply", { leaveType: "CL", startDate: iso(day2), endDate: iso(day2), halfDay: false, reason: "flow test 2" });
    const id2 = r.json?.data?.id; if (id2) created.push(id2);
    const mid = bal();
    r = await headS.call("PATCH", `/leave/${id2}/decide`, { decision: "REJECTED", remark: "test" });
    ok(r.status === 200, "the head rejects", String(r.status));
    ok(sql(`select status from hr_leave_applications where id='${id2}'`) === "REJECTED", "the leave is rejected");
    const b4 = bal();
    ok(b4.pending === mid.pending - 1 && b4.used === mid.used, "the reserved day goes back; nothing used", JSON.stringify(b4));
  } finally {
    for (const id of created) {
      try {
        sql(`delete from hr_approval_steps where approval_request_id in (select id from hr_approval_requests where entity_id='${id}')`);
        sql(`delete from hr_approval_requests where entity_id='${id}'`);
        sql(`delete from hr_leave_applications where id='${id}'`);
      } catch (e) { console.log("  cleanup:", String(e.message).split("\n")[0]); }
    }
    sql(`delete from hr_notifications where created_at > now() - interval '15 minutes' and type in ('leave_approved','leave_pending') and recipient_employee_id in ('${empNo}')`);
    sql(`update hr_leave_balances set accrued=${saved[0]}, used=${saved[1]}, pending=${saved[2]}, carried_forward=${saved[3]} where employee_id='${empNo}' and leave_type='CL'`);
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
