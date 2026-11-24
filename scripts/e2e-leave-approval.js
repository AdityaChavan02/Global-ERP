// Leave approval routing check through the real API; restores the leave balances and removes what it creates.
const base = "http://localhost:5000/api";
const prisma = require("/app/dist/prisma/client").default;
const out = [];
const ok = (name, cond, extra = "") => out.push(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  -> " + extra : ""}`);
async function session(email, password) {
  let cookie = "";
  const call = async (method, path, body) => {
    const r = await fetch(base + path, { method, headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const sc = r.headers.getSetCookie ? r.headers.getSetCookie() : [];
    if (sc.length) cookie = sc.map((c) => c.split(";")[0]).join("; ");
    let j = {}; try { j = await r.json(); } catch {}
    return { status: r.status, body: j };
  };
  const l = await call("POST", "/login", { email, password });
  return { call, login: l };
}
(async () => {
  const created = [];
  const saved = await prisma.leaveBalance.findMany({ where: { employeeId: { in: ["EMP013", "EMP002"] }, leaveType: "CL" } });
  try {
    const day = new Date(); day.setDate(day.getDate() + 60);
    const iso = (d) => d.toISOString().slice(0, 10);
    const d1 = iso(day); const d2 = new Date(day); d2.setDate(d2.getDate() + 10);

    const emp = await session("jayashreehande@erp.local", "123456");
    ok("employee signs in", emp.login.status === 200, String(emp.login.status));
    let r = await emp.call("POST", "/leave/apply", { leaveType: "CL", startDate: d1, endDate: d1, halfDay: false, reason: "test" });
    const appId = r.body?.data?.id; created.push(appId);
    ok("employee applies for leave", r.status === 201 && !!appId, String(r.status) + " " + (r.body?.message || ""));
    const stages1 = (await prisma.approvalRequest.findFirst({ where: { entityId: appId } }))?.stages;
    ok("an employee's leave goes to the department head only", JSON.stringify(stages1) === JSON.stringify(["MANAGER"]), JSON.stringify(stages1));

    const hr = await session("hr@erp.local", "123456");
    r = await hr.call("PATCH", `/leave/${appId}/decide`, { decision: "APPROVED" });
    ok("HR cannot approve it", r.status === 400 || r.status === 403, String(r.status) + " " + (r.body?.message || ""));

    const head = await session("tushargaikwad@erp.local", "123456");
    ok("department head signs in", head.login.status === 200, String(head.login.status) + " " + JSON.stringify(head.login.body).slice(0, 80));
    r = await head.call("PATCH", `/leave/${appId}/decide`, { decision: "APPROVED" });
    ok("the department head approves it", r.status === 200, String(r.status) + " " + (r.body?.message || ""));
    const app = await prisma.leaveApplication.findUnique({ where: { id: appId } });
    ok("the leave is now approved", app?.status === "APPROVED", app?.status);

    // the department head's own leave goes to the director only
    r = await head.call("POST", "/leave/apply", { leaveType: "CL", startDate: iso(d2), endDate: iso(d2), halfDay: false, reason: "test" });
    const headApp = r.body?.data?.id; created.push(headApp);
    ok("the department head applies for leave", r.status === 201 && !!headApp, String(r.status) + " " + (r.body?.message || ""));
    const stages2 = (await prisma.approvalRequest.findFirst({ where: { entityId: headApp } }))?.stages;
    ok("a department head's leave goes to the director only", JSON.stringify(stages2) === JSON.stringify(["DIRECTOR"]), JSON.stringify(stages2));
    r = await hr.call("PATCH", `/leave/${headApp}/decide`, { decision: "APPROVED" });
    ok("HR cannot approve a department head's leave", r.status === 400 || r.status === 403, String(r.status));
    r = await head.call("PATCH", `/leave/${headApp}/decide`, { decision: "APPROVED" });
    ok("the head cannot approve their own leave", r.status === 400 || r.status === 403, String(r.status));
    const dir = await session("director@erp.local", "123456");
    r = await dir.call("GET", "/approvals/pending");
    ok("the director sees it in their queue", (r.body?.data || []).some((x) => x.leaveApplication?.id === headApp), String(r.status));
    r = await dir.call("PATCH", `/leave/${headApp}/decide`, { decision: "APPROVED" });
    ok("the director approves it", r.status === 200, String(r.status) + " " + (r.body?.message || ""));

    // HR applies on someone's behalf: approved at once
    const d3 = new Date(day); d3.setDate(d3.getDate() + 20);
    r = await hr.call("POST", "/employee/EMP013/leave/regularize", { leaveType: "CL", startDate: iso(d3), endDate: iso(d3), halfDay: false, reason: "test by HR" });
    const hrApp = r.body?.data?.id; created.push(hrApp);
    ok("HR applies leave for a person and it is approved at once", r.status === 201 && r.body?.data?.status === "APPROVED", String(r.status) + " " + (r.body?.data?.status || r.body?.message));
    r = await emp.call("POST", "/employee/EMP002/leave/regularize", { leaveType: "CL", startDate: iso(d3), endDate: iso(d3) });
    ok("an employee cannot use the HR route", r.status === 403, String(r.status));
    r = await head.call("POST", "/employee/EMP013/leave/regularize", { leaveType: "CL", startDate: iso(d3), endDate: iso(d3) });
    ok("a department head cannot use the HR route", r.status === 403, String(r.status));
  } catch (e) {
    out.push("ERROR  " + (e && e.stack ? e.stack.split("\n").slice(0, 3).join(" | ") : e));
  } finally {
    try {
      for (const id of created.filter(Boolean)) {
        const a = await prisma.leaveApplication.findUnique({ where: { id } });
        await prisma.leaveApplication.deleteMany({ where: { id } });
        if (a?.approvalRequestId) await prisma.approvalRequest.deleteMany({ where: { id: a.approvalRequestId } });
      }
      for (const b of saved) await prisma.leaveBalance.update({ where: { id: b.id }, data: { used: b.used, pending: b.pending } });
      out.push("CLEANUP  test leave removed and balances restored");
    } catch (e) { out.push("CLEANUP ERROR " + e.message); }
    console.log(out.join("\n"));
    process.exit(0);
  }
})();
