// One-off: POST a calendar event to the live API and print the FULL error.
const BASE = process.env.API_BASE || "https://example.invalid";
const res = await fetch(BASE + "/api/login", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ email: "karan.singh.demo@example.test", password: "123456" }),
});
const cookie = (res.headers.getSetCookie?.() || [])
  .map((c) => /(^|;\s*)access_token=([^;]+)/.exec(c))
  .filter(Boolean).map((m) => "access_token=" + m[2])[0];
console.log("login", res.status, "cookie?", !!cookie);

const r = await fetch(BASE + "/api/calendar/events", {
  method: "POST",
  headers: { "content-type": "application/json", cookie },
  body: JSON.stringify({ title: "[PROBE] delete me", date: "2026-09-19" }),
});
const j = await r.json().catch(() => null);
console.log("status", r.status);
console.log("body", JSON.stringify(j, null, 2));
