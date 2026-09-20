// Flow test for the inline approve/reject path and its concurrency guard.
// A double-fired "Quick Approve" from the notification panel must decide the
// request exactly once and move the leave balance exactly once.
//
//   node prisma/seed-flow-test.ts (via the DATABASE_URL wrapper)
//   PORT=5099 ... npx tsx src/server.ts
//   node flow-test-approval-race.mjs

const BASE = process.env.FLOW_BASE || "http://localhost:5099";
let PASS = 0, FAIL = 0;
const rec = (n, ok, d) => { ok ? PASS++ : FAIL++; console.log(`${ok ? "PASS" : "FAIL"}  ${n}${d ? "  ::  " + d : ""}`); };
const ck = (list) => { for (const c of list || []) { const m = /access_token=([^;]+)/.exec(c); if (m) return "access_token=" + m[1]; } };
async function login(email, pw = "test1234") {
  const r = await fetch(BASE + "/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: pw }) });
  return { status: r.status, cookie: ck(r.headers.getSetCookie?.()) };
}
const mk = (cookie) => async (method, path, body) => {
  const r = await fetch(BASE + path, { method, headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  let j = null; try { j = await r.json(); } catch {}
  return { status: r.status, j };
};

async function run() {
  const hr = await login("flow.hr@test.local");
  const eng = await login("flow.eng@test.local");
  rec("logins", !!hr.cookie && !!eng.cookie);
  const api = mk(hr.cookie), engApi = mk(eng.cookie);

  // Single-stage HR approval for the duration of this test, so one decision is
  // a full decision and the leave balance moves exactly once. Restored in
  // finally. (The vitest suite shares this DB and needs MANAGER_THEN_HR.)
  let r = await api("PUT", "/api/policy-config/leave.approval.stages", { value: "HR" });
  rec("set leave.approval.stages = HR for this run", r.status === 200, `status ${r.status}`);

  // ---- APPLY ----
  console.log("\n=== APPLY ===");
  r = await engApi("POST", "/api/leave/apply", {
    leaveType: "CL", startDate: "2026-12-20", endDate: "2026-12-21", halfDay: false, reason: "Family function",
  });
  rec("engineer applies for 2 days CL", r.status === 200 || r.status === 201, `status ${r.status} ${JSON.stringify(r.j)?.slice(0, 160)}`);

  r = await engApi("GET", "/api/leave/my-balance");
  const clBefore = (r.j?.data ?? r.j)?.find?.((b) => b.leaveType === "CL") ?? (Array.isArray(r.j) ? r.j.find((b) => b.leaveType === "CL") : null);
  rec("CL balance is reserved as pending after apply", clBefore?.pending === 2, `pending ${clBefore?.pending}`);

  // ---- FIND THE APPROVAL NOTIFICATION ----
  console.log("\n=== NOTIFICATION ===");
  r = await api("GET", "/api/notifications?category=approvals");
  const list = r.j?.data ?? [];
  const notif = list.find((n) => n.type === "leave_approval_pending" && n.relatedEntityId && n.relatedEntityId !== "la_seed" && /2 day/.test(n.body || ""));
  rec("HR has a real leave_approval_pending notification", !!notif, `of ${list.length} approvals`);
  const nid = notif?.id;

  // guard checks
  const taskNotif = list.find((n) => n.type !== "leave_approval_pending");
  if (taskNotif) {
    r = await api("PATCH", `/api/notifications/${taskNotif.id}/quick-decide`, { decision: "APPROVED" });
    rec("quick-decide on a non-approval notification is rejected", r.status === 400 || r.status === 422, `status ${r.status}`);
  }
  r = await api("PATCH", `/api/notifications/${nid}/quick-decide`, { decision: "MAYBE" });
  rec("quick-decide rejects an invalid decision", r.status === 400);
  r = await engApi("PATCH", `/api/notifications/${nid}/quick-decide`, { decision: "APPROVED" });
  rec("a non-recipient cannot quick-decide someone else's notification", r.status === 404, `status ${r.status}`);

  // ---- THE RACE ----
  console.log("\n=== RACE ===");
  const [a, b] = await Promise.all([
    api("PATCH", `/api/notifications/${nid}/quick-decide`, { decision: "APPROVED" }),
    api("PATCH", `/api/notifications/${nid}/quick-decide`, { decision: "APPROVED" }),
  ]);
  const codes = [a.status, b.status].sort((x, y) => x - y);
  rec("concurrent quick-approve: exactly one wins, the other is turned away",
    codes[0] === 200 && (codes[1] === 409 || codes[1] === 400), `statuses ${codes.join(" + ")}`);

  r = await engApi("GET", "/api/leave/my-balance");
  const clAfter = (Array.isArray(r.j) ? r.j : r.j?.data ?? []).find((x) => x.leaveType === "CL");
  rec("leave balance moved exactly once (used 2, pending 0)",
    clAfter?.used === 2 && clAfter?.pending === 0, `used ${clAfter?.used} pending ${clAfter?.pending}`);

  r = await engApi("GET", "/api/leave/my-applications");
  const apps = (Array.isArray(r.j) ? r.j : r.j?.data ?? []).filter((x) => x.leaveType === "CL");
  rec("exactly one CL application, status APPROVED", apps.length === 1 && apps[0].status === "APPROVED", `${apps.length} app(s), ${apps[0]?.status}`);

  // a third decide after the fact is a clean 4xx, not a second mutation
  r = await api("PATCH", `/api/notifications/${nid}/quick-decide`, { decision: "REJECTED" });
  rec("a later decide on the settled request is refused", r.status >= 400, `status ${r.status}`);
}

async function main() {
  const hr = await login("flow.hr@test.local");
  const restore = mk(hr.cookie);
  try {
    await run();
  } finally {
    await restore("PUT", "/api/policy-config/leave.approval.stages", { value: "MANAGER_THEN_HR" });
  }
  console.log(`\n=== ${PASS} passed, ${FAIL} failed ===`);
  process.exit(FAIL ? 1 : 0);
}
main().catch((e) => { console.error("FATAL", e); process.exit(2); });
