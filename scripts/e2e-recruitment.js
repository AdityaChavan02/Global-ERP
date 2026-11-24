// End to end check of recruitment and onboarding through the real API. Creates test data and removes it again.
const base = "http://localhost:5000/api";
const prisma = require("/app/dist/prisma/client").default;
let cookie = "";
const out = [];
const ok = (name, cond, extra = "") => { out.push(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  -> " + extra : ""}`); return cond; };
async function call(method, path, body, withCookie = true) {
  const r = await fetch(base + path, { method, headers: { "Content-Type": "application/json", ...(withCookie && cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const sc = r.headers.getSetCookie ? r.headers.getSetCookie() : [];
  if (sc.length) cookie = sc.map((c) => c.split(";")[0]).join("; ");
  let j = {}; try { j = await r.json(); } catch {}
  return { status: r.status, body: j };
}
(async () => {
  let roleId, candId;
  try {
    // 1. sign in
    let r = await call("POST", "/login", { email: "hr@erp.local", password: "123456" }, false);
    ok("HR can sign in", r.status === 200, String(r.status));
    r = await call("POST", "/login", { email: "hr@erp.local", password: "wrong-password" }, false);
    ok("wrong password is refused", r.status === 401 || r.status === 400, String(r.status));
    // 2. protected routes need a login
    r = await call("GET", "/recruitment/roles", null, false);
    ok("recruitment API refuses a visitor with no login", r.status === 401 || r.status === 403, String(r.status));
    // 3. role title is capitalised
    r = await call("POST", "/recruitment/roles", { title: "pipeline  test engineer", department: "Lab", headcount: 1 });
    roleId = r.body?.role?.id;
    ok("role created with every word capitalised", r.status === 201 && r.body.role.title === "Pipeline Test Engineer", r.body?.role?.title);
    r = await call("GET", "/recruitment/role-titles");
    ok("new title appears in the dropdown list", (r.body.titles || []).includes("Pipeline Test Engineer"));
    // 4. candidate
    r = await call("POST", "/recruitment/candidates", { name: "Pipeline Tester", email: "pipeline.tester@example.com", roleId });
    candId = r.body?.candidate?.id;
    ok("candidate added", r.status === 201 && !!candId, String(r.status) + " " + (r.body?.error || ""));
    r = await call("POST", "/recruitment/candidates", { name: "Pipeline Tester", email: "PIPELINE.tester@example.com", roleId });
    ok("same email for the same role is refused", r.status === 409, String(r.status));
    r = await call("POST", "/recruitment/candidates", { name: "Bad Email", email: "not-an-email", roleId });
    ok("a malformed email is refused", r.status === 400, String(r.status));
    // 5. application form link (mail may be unavailable; the form must still exist)
    r = await call("POST", "/recruitment/candidates/application-form", { candidateId: candId });
    ok("application form request handled", r.status === 200 || r.status === 201, String(r.status) + " " + JSON.stringify(r.body).slice(0, 120));
    const sub = await prisma.recruitmentFormSubmission.findFirst({ where: { candidateId: candId }, orderBy: { sentAt: "desc" } });
    ok("a form with a secret token was created", !!sub?.token && String(sub.token).length >= 24, sub ? `token length ${String(sub.token).length}` : "none");
    if (sub?.token) {
      // 6. public form by token
      r = await call("GET", `/public/recruitment-form/${sub.token}`, null, false);
      ok("the candidate can open the form with the token", r.status === 200, String(r.status));
      r = await call("GET", `/public/recruitment-form/${"x".repeat(40)}`, null, false);
      ok("a wrong token gets nothing", r.status === 404 || r.status === 400, String(r.status));
      r = await call("GET", `/public/recruitment-form/..%2F..%2Fetc%2Fpasswd`, null, false);
      ok("a path trick gets nothing", r.status !== 200, String(r.status));
      r = await call("POST", `/public/recruitment-form/${sub.token}`, { formData: { fullName: "Pipeline Tester", note: "<script>alert(1)</script>" } }, false);
      ok("the candidate can submit the form", r.status === 200 || r.status === 201, String(r.status) + " " + JSON.stringify(r.body).slice(0, 100));
      r = await call("POST", `/public/recruitment-form/${sub.token}`, { formData: { fullName: "Again" } }, false);
      ok("a second submission on the same link is refused", r.status >= 400, String(r.status));
    }
    // 7. the HR sees it and a non-HR login does not
    r = await call("GET", "/recruitment/candidates");
    ok("HR sees the candidate", (r.body.candidates || []).some((c) => c.id === candId));
    cookie = "";
    r = await call("POST", "/login", { email: "tipannanikumbhe@erp.local", password: "123456" }, false);
    r = await call("GET", "/recruitment/candidates");
    ok("an ordinary employee cannot read recruitment data", r.status === 403 || r.status === 401, String(r.status));
    r = await call("GET", "/employees?limit=5");
    ok("an ordinary employee cannot list the employee master", r.status === 403 || r.status === 401, String(r.status));
  } catch (e) {
    out.push("ERROR  " + (e && e.message));
  } finally {
    // clean up everything the test created
    try {
      if (candId) {
        await prisma.recruitmentFormSubmission.deleteMany({ where: { candidateId: candId } });
        await prisma.interviewRound.deleteMany({ where: { candidateId: candId } }).catch(() => undefined);
        await prisma.recruitmentCandidate.deleteMany({ where: { id: candId } });
      }
      if (roleId) await prisma.recruitmentRole.deleteMany({ where: { id: roleId } });
      await prisma.recruitmentRoleTitle.deleteMany({ where: { titleKey: "pipeline test engineer" } });
      const left = await prisma.recruitmentCandidate.count();
      out.push(`CLEANUP  candidates left in the system: ${left}`);
    } catch (e) { out.push("CLEANUP ERROR " + e.message); }
    console.log(out.join("\n"));
    process.exit(0);
  }
})();
