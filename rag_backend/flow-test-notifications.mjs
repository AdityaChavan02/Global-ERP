// Flow test for the notification panel (categories, mark-all, soft delete)
// and the cross-cutting reminders (CRUD, snooze, imminent).
//
//   node prisma/seed-flow-test.ts   (via the DATABASE_URL wrapper)
//   PORT=5099 ... npx tsx src/server.ts
//   node flow-test-notifications.mjs

const BASE = process.env.FLOW_BASE || "http://localhost:5099";
let PASS = 0, FAIL = 0;
const rec = (n, ok, d) => { ok ? PASS++ : FAIL++; console.log(`${ok ? "PASS" : "FAIL"}  ${n}${d ? "  ::  " + d : ""}`); };
const ck = (list) => { for (const c of list || []) { const m = /access_token=([^;]+)/.exec(c); if (m) return "access_token=" + m[1]; } };

async function login(email, password = "test1234") {
  const r = await fetch(BASE + "/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password }) });
  return { status: r.status, cookie: ck(r.headers.getSetCookie?.()) };
}
const mk = (cookie) => async (method, path, body) => {
  const r = await fetch(BASE + path, { method, headers: { "content-type": "application/json", cookie }, body: body === undefined ? undefined : JSON.stringify(body) });
  let j = null; try { j = await r.json(); } catch {}
  return { status: r.status, j };
};

async function main() {
  const hr = await login("flow.hr@test.local");
  rec("login HR", hr.status === 200 && !!hr.cookie);
  if (!hr.cookie) process.exit(1);
  const api = mk(hr.cookie);

  console.log("\n=== NOTIFICATION PANEL ===");
  let r = await api("GET", "/api/notifications");
  rec("list carries a category on every row",
    r.status === 200 && r.j?.data?.length >= 4 && r.j.data.every((n) => typeof n.category === "string"),
    `categories ${[...new Set(r.j?.data?.map((n) => n.category))].join(",")}`);

  r = await api("GET", "/api/notifications?category=approvals");
  rec("?category filter works", r.status === 200 && r.j?.data?.length >= 1 && r.j.data.every((n) => n.category === "approvals"));

  r = await api("GET", "/api/notifications");
  const leaveN = r.j?.data?.find((n) => n.type === "leave_approval_pending");
  const taskN = r.j?.data?.find((n) => n.type === "task_assigned");
  rec("quickDecidable flags the inline-decidable rows only",
    leaveN?.quickDecidable === true && taskN?.quickDecidable === false,
    `leave ${leaveN?.quickDecidable} task ${taskN?.quickDecidable}`);

  r = await api("GET", "/api/notifications/unread-count");
  rec("unread breakdown by category", r.status === 200 && r.j?.count >= 4 && typeof r.j?.byCategory?.mentions === "number",
    JSON.stringify(r.j?.byCategory));

  const someId = (await api("GET", "/api/notifications")).j.data[0].id;
  r = await api("PATCH", `/api/notifications/${someId}/read`, { read: true });
  rec("mark one read", r.status === 200);
  r = await api("PATCH", `/api/notifications/${someId}/read`, { read: false });
  rec("mark it unread again", r.status === 200);

  r = await api("POST", "/api/notifications/read-all", { category: "tasks" });
  rec("mark all read in one category", r.status === 200 && r.j?.count >= 1);
  r = await api("GET", "/api/notifications/unread-count");
  rec("tasks category now zero unread", r.j?.byCategory?.tasks === 0);

  r = await api("DELETE", `/api/notifications/${someId}`);
  rec("soft delete removes it from the list", r.status === 200);
  r = await api("GET", "/api/notifications");
  rec("deleted notification is gone", !r.j.data.some((n) => n.id === someId));

  console.log("\n=== REMINDERS ===");
  const soon = new Date(Date.now() + 3 * 60 * 1000).toISOString(); // within the 5-min lead window
  r = await api("POST", "/api/reminders", { title: "Call the vendor", note: "HVAC drawings", entityType: "task", entityId: "task_seed", dueAt: soon, frequency: "ONCE" });
  const remId = r.j?.data?.id;
  rec("create reminder", r.status === 201 && !!remId && r.j.data.status === "SCHEDULED" && r.j.data.nextFireAt);

  r = await api("GET", "/api/reminders?entityType=task&entityId=task_seed");
  rec("list by entity", r.status === 200 && r.j?.data?.some((x) => x.id === remId));

  r = await api("GET", "/api/reminders/imminent");
  rec("imminent picks up the soon-due reminder", r.status === 200 && r.j?.data?.some((x) => x.id === remId));

  r = await api("PATCH", `/api/reminders/${remId}`, { title: "Call the vendor back", frequency: "WEEKLY" });
  rec("update reminder", r.status === 200 && r.j?.data?.title === "Call the vendor back" && r.j.data.frequency === "WEEKLY");

  r = await api("POST", `/api/reminders/${remId}/snooze`, { minutes: 30 });
  rec("snooze pushes nextFireAt out", r.status === 200 && new Date(r.j.data.nextFireAt).getTime() > Date.now() + 20 * 60 * 1000);

  r = await api("DELETE", `/api/reminders/${remId}`);
  rec("delete reminder", r.status === 200);

  console.log("\n=== RBAC ===");
  const eng = await login("flow.eng@test.local");
  const engApi = mk(eng.cookie);
  r = await engApi("GET", "/api/reminders");
  rec("junior sees only their own reminders (empty)", r.status === 200 && Array.isArray(r.j?.data) && r.j.data.length === 0, `count ${r.j?.data?.length}`);

  console.log(`\n=== ${PASS} passed, ${FAIL} failed ===`);
  process.exit(FAIL ? 1 : 0);
}
main().catch((e) => { console.error("FATAL", e); process.exit(2); });
