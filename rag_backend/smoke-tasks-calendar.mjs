// Smoke test: task time-tracking + calendar events against a live API.
//   API_BASE=https://example.invalid node smoke-tasks-calendar.mjs
// Defaults to the prod API. Creates a few clearly-labelled [SMOKE] rows and
// hard-deletes them at the end (delete cascades time entries + activity).
// Personas are the seeded design test logins (password 123456).

const BASE = process.env.API_BASE || "https://example.invalid";
const PW = process.env.SMOKE_PW || "123456";

const PERSONAS = {
  karan: "karan.singh.demo@example.test",    // dept-mechanical / Utility
  sneha: "sneha.kulkarni.demo@example.test", // dept-mechanical / ELV
  mech: "mechanical@globalerp.com",             // dept-mechanical HOD
};

const jars = {};
let PASS = 0, FAIL = 0;
const rec = (name, ok, detail) => {
  ok ? PASS++ : FAIL++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  ::  " + detail : ""}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function cookieFromSetCookie(list) {
  for (const c of list || []) {
    const m = /(^|;\s*)access_token=([^;]+)/.exec(c);
    if (m) return "access_token=" + m[2];
  }
  return null;
}

async function api(persona, method, path, body) {
  const headers = { "content-type": "application/json" };
  if (persona && jars[persona]) headers.cookie = jars[persona].cookie;
  const res = await fetch(BASE + path, {
    method, headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try { json = await res.json(); } catch { /* non-json */ }
  return { status: res.status, json };
}

async function login(name) {
  const res = await fetch(BASE + "/api/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: PERSONAS[name], password: PW }),
  });
  const json = await res.json().catch(() => null);
  const cookie = cookieFromSetCookie(res.headers.getSetCookie?.());
  if (res.status !== 200 || !cookie) {
    throw new Error(`login ${name} failed: ${res.status} ${JSON.stringify(json)}`);
  }
  jars[name] = { cookie, user: json.user };
  console.log(`  ${name}: empno=${json.user.employee_id} role=${json.user.role} dept=${json.user.department_id}`);
}

async function main() {
  console.log(`=== target ${BASE} ===\n=== LOGIN ===`);
  for (const n of Object.keys(PERSONAS)) await login(n);
  const SNEHA = jars.sneha.user.employee_id;
  // "head" visibility only applies if the role is actually a head role
  const HEAD_ROLES = ["TEAM_LEADER", "SENIOR_MANAGER", "MANAGEMENT"];
  const mechIsHead = HEAD_ROLES.includes(jars.mech.user.role);

  const ts = new Date().toISOString();
  let t1, t2, ev1;

  try {
    console.log("\n=== A. TIME TRACKING (as karan) ===");
    let r = await api("karan", "POST", "/api/tasks", { title: `[SMOKE] time-tracking A ${ts}` });
    t1 = r.json?.task?.id;
    rec("A1 create task T1", r.status === 201 && !!t1, `status ${r.status}`);

    r = await api("karan", "POST", "/api/tasks", { title: `[SMOKE] time-tracking B ${ts}` });
    t2 = r.json?.task?.id;
    rec("A2 create task T2", r.status === 201 && !!t2, `status ${r.status}`);

    r = await api("karan", "POST", `/api/tasks/${t1}/time/start`, {});
    const e1 = r.json?.entry?.id;
    rec("A3 start timer on T1", r.status === 201 && !!e1 && r.json.entry.endedAt == null);

    r = await api("karan", "GET", `/api/tasks/${t1}`);
    let running = (r.json?.task?.timeEntries || []).filter((x) => x.endedAt == null);
    rec("A4 T1 shows 1 running entry", r.status === 200 && running.length === 1, `running ${running.length}`);

    await sleep(3500);

    r = await api("karan", "POST", `/api/tasks/${t2}/time/start`, {});
    rec("A5 start timer on T2", r.status === 201 && !!r.json?.entry?.id);

    r = await api("karan", "GET", `/api/tasks/${t1}`);
    const e1row = (r.json?.task?.timeEntries || []).find((x) => x.id === e1);
    rec("A6 one-running invariant: T1 timer auto-stopped",
      !!e1row && e1row.endedAt != null && e1row.durationSeconds >= 2 && e1row.durationSeconds <= 20,
      `dur ${e1row?.durationSeconds}s`);

    r = await api("karan", "GET", `/api/tasks/${t2}`);
    running = (r.json?.task?.timeEntries || []).filter((x) => x.endedAt == null);
    rec("A7 exactly one open entry (on T2)", running.length === 1, `open ${running.length}`);

    r = await api("karan", "POST", `/api/tasks/${t2}/time/stop`, { note: "smoke stop" });
    rec("A8 stop timer on T2", r.status === 200 && r.json?.entry?.endedAt != null && r.json?.entry?.note === "smoke stop");

    r = await api("karan", "POST", `/api/tasks/${t1}/time`, { minutes: 15, note: "smoke manual" });
    rec("A9 manual 15m entry on T1", r.status === 201 && r.json?.entry?.durationSeconds === 900);

    r = await api("karan", "POST", `/api/tasks/${t2}/time/stop`, {});
    rec("A10 stop with nothing running -> 404", r.status === 404);

    r = await api("karan", "POST", `/api/tasks/${t1}/time`, { minutes: 0 });
    rec("A11 manual entry minutes=0 -> 400", r.status === 400, `status ${r.status}`);

    console.log("\n=== B. TIME-ENTRY RLS VISIBILITY ===");
    r = await api("sneha", "GET", `/api/tasks/${t1}`);
    rec("B1 unrelated junior (sneha) cannot GET T1 -> 404", r.status === 404, `status ${r.status}`);

    r = await api("sneha", "GET", `/api/tasks?scope=mine`);
    rec("B2 T1 absent from sneha's task list",
      r.status === 200 && !(r.json?.tasks || []).some((x) => x.id === t1));

    if (mechIsHead) {
      r = await api("mech", "GET", `/api/tasks/${t1}`);
      rec("B3 head sees karan's time entries on T1",
        r.status === 200 && (r.json?.task?.timeEntries || []).length >= 2);
    } else {
      console.log("SKIP  B3 head visibility (mechanical@ role is not a head role on this env)");
    }

    console.log("\n=== C. CALENDAR EVENTS ===");
    let c = await api("karan", "POST", "/api/calendar/events", { title: `[SMOKE] event ${ts}`, date: "2026-09-19" });
    ev1 = c.json?.event?.id;
    rec("C1 create event (karan, no project/attendees)", c.status === 201 && !!ev1,
      `status ${c.status}${c.status !== 201 ? " :: " + JSON.stringify(c.json?.error)?.slice(0, 200) : ""}`);

    if (ev1) {
      c = await api("karan", "GET", `/api/calendar/events?from=2026-09-01&to=2026-09-30`);
      rec("C2 karan (creator) sees the event", (c.json?.events || []).some((e) => e.id === ev1));

      c = await api("sneha", "GET", `/api/calendar/events?from=2026-09-01&to=2026-09-30`);
      rec("C3 sneha (no relation) does NOT see the event", !(c.json?.events || []).some((e) => e.id === ev1));

      c = await api("karan", "PATCH", `/api/calendar/events/${ev1}`, { title: `[SMOKE] event edited ${ts}`, attendeeIds: [SNEHA] });
      rec("C4 karan edits event + adds sneha as attendee",
        c.status === 200 && c.json?.event?.title?.includes("edited") &&
        (c.json?.event?.attendees || []).some((a) => a.employeeId === SNEHA));

      c = await api("sneha", "GET", `/api/calendar/events?from=2026-09-01&to=2026-09-30`);
      rec("C5 sneha (now attendee) sees the event", (c.json?.events || []).some((e) => e.id === ev1));

      c = await api("sneha", "PATCH", `/api/calendar/events/${ev1}`, { title: "hacked by attendee" });
      const check = await api("karan", "GET", `/api/calendar/events?from=2026-09-01&to=2026-09-30`);
      const stillOriginal = (check.json?.events || []).find((e) => e.id === ev1)?.title?.includes("edited");
      rec("C6 attendee (sneha) cannot edit the event", c.status >= 400 && !!stillOriginal, `status ${c.status}`);

      c = await api("karan", "DELETE", `/api/calendar/events/${ev1}`);
      rec("C7 creator (karan) deletes the event", c.status === 200);
      if (c.status === 200) ev1 = null;
    }
  } finally {
    console.log("\n=== CLEANUP ===");
    for (const [label, id] of [["T1", t1], ["T2", t2]]) {
      if (!id) continue;
      const d = await api("karan", "DELETE", `/api/tasks/${id}`);
      const g = await api("karan", "GET", `/api/tasks/${id}`);
      rec(`cleanup delete ${label}`, d.status === 200 && g.status === 404);
    }
    if (ev1) {
      const d = await api("karan", "DELETE", `/api/calendar/events/${ev1}`);
      rec("cleanup delete leftover event", d.status === 200);
    }
    for (const n of Object.keys(jars)) await api(n, "POST", "/api/logout", {});
  }

  console.log(`\n=== SUMMARY: ${PASS} passed, ${FAIL} failed ===`);
  process.exit(FAIL ? 1 : 0);
}

main().catch((e) => { console.error("FATAL", e); process.exit(2); });
