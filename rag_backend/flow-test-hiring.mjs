// Flow test for the hiring pipeline: send offer -> candidate accepts ->
// onboarding row -> HR routes an agreement -> CEO signs -> candidate signs.
// Plus the feedback HR-review block and the public exit-interview token.
//
//   node prisma/seed-flow-test.ts (via the DATABASE_URL wrapper)
//   PORT=5099 ... npx tsx src/server.ts
//   node flow-test-hiring.mjs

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
const pub = mk(null);

async function main() {
  const hr = await login("flow.hr@test.local");
  const ceo = await login("flow.ceo@test.local");
  const eng = await login("flow.eng@test.local");
  rec("logins", hr.cookie && ceo.cookie && eng.cookie);
  const api = mk(hr.cookie), ceoApi = mk(ceo.cookie), engApi = mk(eng.cookie);

  // ---- ROLE ----
  console.log("\n=== ROLE ===");
  let r = await api("POST", "/api/recruitment/roles", { title: "Electrical Engineer", department: "Electrical", headcount: 2 });
  const roleId = r.j?.role?.id;
  rec("HR opens a role", r.status === 201 && !!roleId && r.j.role.status === "Open");

  r = await api("GET", "/api/recruitment/roles");
  rec("role appears in the list with zero candidates", r.status === 200 && r.j?.roles?.some((x) => x.id === roleId && x.candidateCount === 0));

  // ---- OFFER ----
  console.log("\n=== OFFER ===");
  r = await api("POST", "/api/recruitment/candidates", { name: "Nikhil Bose", email: "nikhil.bose@ext.test", roleId });
  const cid = r.j?.candidate?.id;
  rec("HR adds a candidate to the role (title/dept inherited)", r.status === 201 && !!cid && r.j.candidate.roleId === roleId && r.j.candidate.positionTitle === "Electrical Engineer" && r.j.candidate.department === "Electrical");

  r = await api("GET", `/api/recruitment/roles/${roleId}`);
  rec("role detail lists its candidate", r.status === 200 && r.j?.role?.candidates?.some((c) => c.id === cid));

  r = await api("GET", `/api/recruitment/candidates?roleId=${roleId}`);
  rec("candidates filter by roleId", r.status === 200 && r.j?.candidates?.length === 1 && r.j.candidates[0].id === cid);

  r = await api("PATCH", `/api/recruitment/roles/${roleId}`, { status: "On Hold" });
  rec("HR changes the role status", r.status === 200 && r.j?.role?.status === "On Hold");

  r = await api("POST", `/api/hiring/candidates/${cid}/send-offer`, { annualCtc: "1500000", joiningDate: "2026-12-01", designation: "Electrical Engineer" });
  const acceptUrl = r.j?.acceptUrl;
  const offerToken = acceptUrl?.split("/offer/")[1];
  rec("HR sends offer -> token + stage Offer", r.status === 201 && !!offerToken);

  r = await pub("GET", `/api/public/offer/${offerToken}`);
  rec("public GET offer", r.j?.success && r.j.offer.candidateName === "Nikhil Bose" && r.j.offer.annualCtc === "1500000");

  r = await pub("POST", `/api/public/offer/${offerToken}/accept`, { name: "Nikhil Bose" });
  rec("candidate accepts", r.j?.success === true);
  r = await pub("POST", `/api/public/offer/${offerToken}/accept`, { name: "X" });
  rec("second accept is a no-op", r.j?.success === true && r.j.alreadyAccepted === true);

  // ---- ONBOARDING PIPELINE ----
  console.log("\n=== PIPELINE ===");
  r = await api("GET", "/api/hiring/pipeline");
  const row = r.j?.data?.find((x) => x.email === "nikhil.bose@ext.test");
  rec("accepted candidate appears in the pipeline as OfferAccepted", r.status === 200 && row?.stage === "OfferAccepted", `stage ${row?.stage}`);
  const onbId = row?.id;

  r = await api("POST", `/api/hiring/onboarding/${onbId}/start`, {});
  rec("start onboarding -> package links", r.status === 200 && !!r.j?.links?.portal);

  // simulate the candidate filling the onboarding form (a real one is large)
  await pub("POST", "/api/forms/onboarding/submit", { candidateId: onbId, name: "Nikhil Bose", email: "nikhil.bose@ext.test", department: "Electrical", formData: {
    name: "Nikhil Bose", presentEmail: "nikhil.bose@company.test", department: "Electrical", designation: "Electrical Engineer",
    dateOfJoining: "2026-12-01", dateOfBirth: "1996-04-10", presentMobile: "9998887770", presentAddress: "Nerul",
    bloodGroup: "O+", maritalStatus: "Single", nationality: "Indian", panNo: "ABCDE1234F",
  } });
  r = await api("GET", "/api/hiring/pipeline");
  rec("pipeline now shows Submitted", r.j?.data?.find((x) => x.id === onbId)?.stage === "Submitted");

  // ---- AGREEMENT ----
  console.log("\n=== AGREEMENT ===");
  r = await api("POST", "/api/hiring/agreements", { onboardingId: onbId, empNo: "EMP_HIRE_FLOW2", systemRole: "JUNIOR", loginEmail: "nikhil.bose@company.test", designation: "Electrical Engineer", joiningDate: "2026-12-01" });
  const agId = r.j?.agreement?.id;
  rec("HR routes the agreement to the CEO", r.status === 201 && r.j?.agreement?.status === "HrApproved" && !!agId);

  r = await ceoApi("GET", "/api/tasks?scope=mine");
  const ceoSignTask = r.j?.tasks?.find((t) => t.autoKind === "agreement-sign" && t.title.includes("Nikhil Bose"));
  rec("auto-task: CEO gets an 'agreement-sign' task", !!ceoSignTask, `found ${r.j?.tasks?.filter((t) => t.autoKind === "agreement-sign").length ?? 0}`);

  r = await engApi("GET", "/api/hiring/agreements");
  rec("a junior cannot list agreements", r.status === 403, `status ${r.status}`);

  r = await ceoApi("GET", "/api/hiring/agreements?status=HrApproved");
  rec("CEO sees the pending agreement", r.status === 200 && r.j?.data?.some((a) => a.id === agId));

  r = await api("POST", `/api/hiring/agreements/${agId}/ceo-sign`, { signatureName: "Flow CEO" });
  rec("HR cannot sign as the CEO", r.status === 400 && /only the ceo/i.test(r.j?.message || ""));

  r = await ceoApi("POST", `/api/hiring/agreements/${agId}/ceo-sign`, { signatureName: "Flow CEO" });
  const signUrl = r.j?.signUrl;
  const agToken = signUrl?.split("/agreement/")[1];
  rec("CEO signs -> CeoSigned + candidate token", r.status === 200 && r.j?.agreement?.status === "CeoSigned" && !!agToken);

  r = await ceoApi("GET", "/api/tasks?scope=mine&includeArchived=1");
  const signedTask = r.j?.tasks?.find((t) => t.id === ceoSignTask?.id);
  rec("auto-task: the 'agreement-sign' task is archived once the CEO signs",
    !!signedTask && !!signedTask.archivedAt && signedTask.status === "COMPLETE", `archivedAt ${signedTask?.archivedAt}`);

  r = await pub("GET", `/api/public/agreement/${agToken}`);
  rec("public GET agreement shows the CEO signature", r.j?.success && r.j.agreement.ceoSignatureName === "Flow CEO" && r.j.agreement.status === "CeoSigned");

  r = await pub("POST", `/api/public/agreement/${agToken}/sign`, { name: "Nikhil Bose" });
  rec("candidate signs -> CandidateSigned", r.j?.success === true);
  r = await pub("GET", `/api/public/agreement/${agToken}`);
  rec("agreement now CandidateSigned, both signatures present",
    r.j.agreement.status === "CandidateSigned" && r.j.agreement.candidateSignatureName === "Nikhil Bose" && !!r.j.agreement.ceoSignedAt);

  // ---- REGISTER IN MASTER ----
  console.log("\n=== REGISTER ===");
  r = await api("POST", "/api/employee/approve", { submissionId: onbId, EMPNO: "EMP_HIRE_FLOW2", systemRole: "JUNIOR", loginEmail: "nikhil.bose@company.test" });
  rec("HR registers -> Employee + login", r.status === 200 && r.j?.employee?.EMPNO === "EMP_HIRE_FLOW2" && r.j?.login?.role === "JUNIOR");
  r = await ceoApi("GET", "/api/hiring/agreements?status=Completed");
  rec("agreement is now Completed with the employeeId",
    r.j?.data?.some((a) => a.id === agId && a.status === "Completed" && a.employeeId === "EMP_HIRE_FLOW2"));
  r = await api("GET", `/api/recruitment/candidates/${cid}`);
  rec("recruitment candidate is now Hired", r.j?.candidate?.stage === "Hired" && r.j.candidate.employeeId === "EMP_HIRE_FLOW2");

  // ---- FEEDBACK HR REVIEW ----
  console.log("\n=== FEEDBACK HR REVIEW ===");
  r = await api("POST", `/api/recruitment/candidates/${cid}/rounds/1/schedule`, { interviewerName: "I", interviewerEmail: "i@ext.test", scheduledAt: "2026-11-01T10:00:00Z" });
  r = await api("POST", `/api/recruitment/candidates/${cid}/rounds/1/feedback-form`, {});
  const fbTok = r.j?.submission?.token;
  await pub("POST", "/api/public/recruitment-form/" + fbTok, { formData: { interviewerName: "I", recommendation: "Recommended" } });
  r = await api("GET", "/api/recruitment/submissions");
  const fbId = r.j.submissions.find((s) => s.formType === "interview_feedback")?.id;
  r = await api("PATCH", `/api/recruitment/submissions/${fbId}/hr-review`, { hrReview: { interviewStatus: "Selected", salaryDiscussionCompleted: true, finalApprovalBy: "Flow HR" } });
  rec("save feedback HR-review block", r.status === 200 && r.j?.hrReview?.interviewStatus === "Selected");
  r = await api("GET", `/api/recruitment/submissions/${fbId}`);
  rec("submission detail returns hrReview", r.j?.submission?.hrReview?.finalApprovalBy === "Flow HR");

  // ---- PUBLIC EXIT INTERVIEW ----
  console.log("\n=== PUBLIC EXIT INTERVIEW ===");
  await api("PUT", "/api/exit/case/EMP_ENG_FLOW", { employeeName: "Flow Engineer", department: "Mechanical", lastWorkingDay: "2026-11-30" });
  r = await api("POST", "/api/exit/case/EMP_ENG_FLOW/interview-token", {});
  const exitTok = r.j?.url?.split("/exit-interview/")[1];
  rec("HR mints an exit-interview token", r.status === 201 && !!exitTok);
  r = await pub("GET", `/api/public/exit-interview/${exitTok}`);
  rec("public GET exit interview", r.j?.success && r.j.form.employeeName === "Flow Engineer");
  r = await pub("POST", `/api/public/exit-interview/${exitTok}`, { formData: { wouldRecommend: "Yes", reasons: ["Relocation"] } });
  rec("employee submits the exit interview", r.j?.success === true);
  r = await api("GET", "/api/exit/case/EMP_ENG_FLOW");
  rec("exit interview slice saved with submittedBy=employee",
    r.j?.data?.exitInterview?.wouldRecommend === "Yes" && r.j.data.exitInterview.submittedBy === "employee");

  console.log(`\n=== ${PASS} passed, ${FAIL} failed ===`);
  process.exit(FAIL ? 1 : 0);
}
main().catch((e) => { console.error("FATAL", e); process.exit(2); });
