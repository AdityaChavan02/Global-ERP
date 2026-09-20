const BASE = "http://localhost:5099";
let P = 0, F = 0;
const rec = (n, ok, d) => { ok ? P++ : F++; console.log(`${ok ? "PASS" : "FAIL"}  ${n}${d ? "  ::  " + d : ""}`); };
function ck(l) { for (const c of l || []) { const m = /access_token=([^;]+)/.exec(c); if (m) return "access_token=" + m[1]; } }
async function login(email) {
  const r = await fetch(BASE + "/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: "test1234" }) });
  const j = await r.json().catch(() => ({}));
  return { cookie: ck(r.headers.getSetCookie?.()), user: j.user, status: r.status };
}
const mk = (cookie) => async (m, p, b) => {
  const r = await fetch(BASE + p, { method: m, headers: { "content-type": "application/json", cookie }, body: b === undefined ? undefined : JSON.stringify(b) });
  let j = null; try { j = await r.json(); } catch {}
  return { status: r.status, j };
};

async function main() {
  const mgr = await login("mgr@t.local"), u1 = await login("u1@t.local"), u2 = await login("u2@t.local");
  rec("logins", mgr.status === 200 && u1.status === 200 && u2.status === 200);
  const M = mk(mgr.cookie), A = mk(u1.cookie), B = mk(u2.cookie);

  // u1 (junior) cannot create a channel
  let r = await A("POST", "/api/channels", { name: "nope" });
  rec("junior cannot create channel -> 403", r.status === 403, `status ${r.status}`);

  // mgr creates a channel with u1
  r = await M("POST", "/api/channels", { name: "mech-team", color: "#010073", memberEmpnos: ["EMP_U1_F"] });
  const chId = r.j?.channel?.id;
  rec("manager creates channel (self=owner, u1=member)", r.status === 201 && !!chId
    && r.j.channel.members.some(x => x.employeeId === "EMP_MGR_F" && x.role === "owner")
    && r.j.channel.members.some(x => x.employeeId === "EMP_U1_F"));

  // u2 not a member -> doesn't see it
  r = await B("GET", "/api/channels");
  rec("non-member u2 does not see the channel", !(r.j?.channels ?? []).some(c => c.id === chId));

  // mgr posts with an @mention of u1 and a /task ref
  const t = await M("POST", "/api/tasks", { title: "[chtest] wire the panel" });
  const taskId = t.j?.task?.id;
  r = await M("POST", `/api/channels/${chId}/messages`, {
    body: "@User One please look at #[chtest] wire the panel",
    mentions: [{ type: "mention", empno: "EMP_U1_F", name: "User One" }, { type: "task", taskId, title: "[chtest] wire the panel" }],
  });
  rec("manager posts message with mention + task ref", r.status === 201 && r.j?.message?.mentions?.length === 2);

  // u1 sees the message
  r = await A("GET", `/api/channels/${chId}/messages`);
  rec("member u1 reads the message", r.status === 200 && r.j.messages.length === 1);

  // u1 got a channel_mention notification
  r = await A("GET", "/api/notifications?unreadOnly=true");
  const mention = (r.j?.data ?? []).find(n => n.type === "channel_mention");
  rec("u1 got a channel_mention notification", !!mention, mention?.title);

  // mgr created the task -> mgr should NOT get task_referenced (self), but let u1 reference it
  r = await A("POST", `/api/channels/${chId}/messages`, { body: "on it #x", mentions: [{ type: "task", taskId, title: "[chtest] wire the panel" }] });
  rec("u1 posts a task ref", r.status === 201);
  r = await M("GET", "/api/notifications?unreadOnly=true");
  const taskRef = (r.j?.data ?? []).find(n => n.type === "task_referenced" && n.relatedEntityId === taskId);
  rec("task creator (mgr) got task_referenced with relatedEntityId", !!taskRef, JSON.stringify(taskRef && { type: taskRef.type, rel: taskRef.relatedEntityId }));

  // DM
  r = await A("POST", "/api/channels/dm", { employeeId: "EMP_U2_F" });
  const dmId = r.j?.channel?.id;
  rec("u1 opens a DM with u2", r.status === 201 && !!dmId);
  r = await A("POST", "/api/channels/dm", { employeeId: "EMP_U2_F" });
  rec("re-opening the DM returns the same channel", r.j?.channel?.id === dmId);
  await A("POST", `/api/channels/${dmId}/messages`, { body: "hey u2" });
  r = await B("GET", `/api/channels/${dmId}/messages`);
  rec("u2 sees the DM message", r.status === 200 && r.j.messages.length === 1);
  r = await M("GET", `/api/channels/${dmId}/messages`);
  rec("manager (not in the DM) is blocked from the DM", r.status !== 200 || (r.j?.messages ?? []).length === 0, `status ${r.status}`);

  // mark read clears unread
  await A("POST", `/api/channels/${chId}/read`, {});
  r = await A("GET", "/api/channels");
  rec("after read, the channel shows no unread", !(r.j?.channels ?? []).find(c => c.id === chId)?.unread);

  // cleanup
  await M("DELETE", `/api/tasks/${taskId}`);
  console.log(`\n=== ${P} passed, ${F} failed ===`);
  process.exit(F ? 1 : 0);
}
main().catch(e => { console.error("FATAL", e); process.exit(2); });
