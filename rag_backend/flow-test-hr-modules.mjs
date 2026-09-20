// End-to-end flow test for the HR modules built this session: recruitment /
// interview tracker, onboarding approve + System Role, and the exit case.
//
// Setup (scratch DB on :55432, never prod):
//   1. seed an HR + a junior login (see the session transcript's seed-flow
//      script) and the dept-hr / dept-structural / dept-mechanical rows
//   2. start the backend against the scratch DB, RLS_DATABASE_URL unset so
//      req.db falls back to the bypass client (route logic under test; RLS
//      is verified separately via psql SET ROLE erp_app):
//        PORT=5099 DATABASE_URL=postgresql://postgres:test@localhost:55432/hrms_test \
//        DIRECT_URL=$DATABASE_URL JWT_SECRET=<from .env> npx tsx src/server.ts
//   3. node flow-test-hr-modules.mjs
// 23/23 passed on 2026-09-03.

const BASE = process.env.FLOW_BASE || "http://localhost:5099";
let PASS = 0, FAIL = 0;
const rec = (n, ok, d) => { ok ? PASS++ : FAIL++; console.log(`${ok ? "PASS" : "FAIL"}  ${n}${d ? "  ::  " + d : ""}`); };

function ck(list) { for (const c of list || []) { const m = /access_token=([^;]+)/.exec(c); if (m) return "access_token=" + m[1]; } }
async function login(email, password = "test1234") {
  const r = await fetch(BASE + "/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password }) });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, cookie: ck(r.headers.getSetCookie?.()), user: j.user };
}
function mk(cookie) {
  return async (method, path, body) => {
    const r = await fetch(BASE + path, { method, headers: { "content-type": "application/json", cookie }, body: body === undefined ? undefined : JSON.stringify(body) });
    let j = null; try { j = await r.json(); } catch {}
    return { status: r.status, j };
  };
}

async function main() {
  const hr = await login("flow.hr@test.local");
  rec("login HR", hr.status === 200 && !!hr.cookie, `status ${hr.status} role ${hr.user?.role}`);
  if (!hr.cookie) { console.log("cannot continue"); process.exit(1); }
  const api = mk(hr.cookie);

  // ---- RECRUITMENT ----
  console.log("\n=== RECRUITMENT ===");
  let r = await api("POST", "/api/recruitment/candidates", { name: "Asha Rao", email: "asha.rao@ext.test", positionTitle: "Structural Engineer", department: "Structural", source: "Referral" });
  const cid = r.j?.candidate?.id;
  rec("create candidate seeds 3 rounds", r.status === 201 && r.j?.candidate?.rounds?.length === 3
    && r.j.candidate.rounds[0].status === "Pending" && r.j.candidate.rounds[1].status === "Locked", `rounds ${JSON.stringify(r.j?.candidate?.rounds?.map(x => x.status))}`);

  r = await api("POST", "/api/recruitment/candidates/application-form", { candidateId: cid });
  const appToken = r.j?.submission?.token;
  rec("send application form -> token + stage Screening", r.status === 201 && !!appToken, `emailed=${r.j?.emailed}`);

  // candidate fills the public form
  r = await fetch(BASE + "/api/public/recruitment-form/" + appToken).then(x => x.json());
  rec("public GET application form", r.success && r.form.formType === "interview_application" && r.form.candidate.name === "Asha Rao");
  r = await fetch(BASE + "/api/public/recruitment-form/" + appToken, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ formData: {
    fullName: "Asha Rao", mobile: "9999999999", email: "asha.rao@ext.test", totalExperience: "5 years", reasonForChange: "Career growth",
    educationRows: [{ qualification: "B.E. Civil", institute: "VJTI", year: "2019", score: "8.4" }],
    employmentRows: [{ company: "ABC Consultants", designation: "Design Engineer", period: "2019-2024", reasonForLeaving: "Better role" }],
  } }) }).then(x => x.json());
  rec("public POST application submit", r.success === true);
  r = await fetch(BASE + "/api/public/recruitment-form/" + appToken, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ formData: { x: 1 } }) }).then(x => x.json());
  rec("public POST twice -> rejected", r.success === false);

  // schedule round 1, then clear it -> round 2 unlocks
  r = await api("POST", `/api/recruitment/candidates/${cid}/rounds/1/schedule`, { interviewerName: "Flow Interviewer", interviewerEmail: "emp_int_flow@test.local", scheduledAt: "2026-09-25T10:00:00.000Z", mode: "Video" });
  rec("schedule round 1", r.status === 200 && r.j?.round?.status === "Scheduled");

  r = await api("POST", `/api/recruitment/candidates/${cid}/rounds/1/feedback-form`, {});
  rec("send round 1 feedback form", r.status === 201 && !!r.j?.submission?.token, `emailed=${r.j?.emailed}`);
  const fbToken = r.j?.submission?.token;
  r = await fetch(BASE + "/api/public/recruitment-form/" + fbToken).then(x => x.json());
  rec("public GET feedback form has roundNumber", r.success && r.form.formType === "interview_feedback" && r.form.roundNumber === 1);

  r = await api("POST", `/api/recruitment/candidates/${cid}/rounds/2/schedule`, { interviewerName: "X" });
  rec("cannot schedule locked round 2 -> 409", r.status === 409);

  r = await api("POST", `/api/recruitment/candidates/${cid}/rounds/1/outcome`, { outcome: "Selected" });
  const rr = r.j?.candidate?.rounds ?? [];
  rec("round 1 Selected -> Cleared, round 2 unlocks to Pending",
    r.status === 200 && rr[0]?.status === "Cleared" && rr[1]?.status === "Pending" && rr[2]?.status === "Locked");

  r = await api("POST", `/api/recruitment/candidates/${cid}/rounds/2/outcome`, { outcome: "Selected" });
  r = await api("POST", `/api/recruitment/candidates/${cid}/rounds/3/outcome`, { outcome: "Selected" });
  rec("all 3 cleared -> stage Offer", r.status === 200 && r.j?.candidate?.stage === "Offer",
    `stage ${r.j?.candidate?.stage} rounds ${JSON.stringify(r.j?.candidate?.rounds?.map(x => x.status))}`);

  r = await api("POST", `/api/recruitment/candidates/${cid}/start-onboarding`, { offeredCtc: "1800000" });
  const onbId = r.j?.candidate?.onboardingCandidateId;
  rec("start onboarding -> OnboardingSubmission + portal link", r.status === 200 && !!onbId && !!r.j?.candidatePortalUrl && r.j.candidate.stage === "Onboarding");

  r = await api("GET", "/api/recruitment/submissions");
  rec("forms log lists application + feedback", r.status === 200 && r.j?.submissions?.length >= 2
    && r.j.submissions.some(s => s.formType === "interview_application" && s.status === "Submitted"));
  const appSubId = r.j?.submissions?.find(s => s.formType === "interview_application")?.id;

  r = await api("GET", `/api/recruitment/submissions/${appSubId}`);
  rec("submission detail returns the filled formData incl structured rows",
    r.status === 200 && r.j?.submission?.formData?.totalExperience === "5 years"
    && r.j.submission.formData?.reasonForChange === "Career growth"
    && Array.isArray(r.j.submission.formData?.educationRows) && r.j.submission.formData.educationRows[0].institute === "VJTI"
    && r.j.submission.formData?.employmentRows?.[0]?.company === "ABC Consultants"
    && r.j.submission.candidate?.name === "Asha Rao",
    `keys ${Object.keys(r.j?.submission?.formData ?? {}).join(",")}`);

  r = await api("GET", "/api/recruitment/stats");
  rec("stats: interviews conducted >= 3", r.status === 200 && r.j?.stats?.interviewsConducted >= 3, JSON.stringify(r.j?.stats));

  // ---- APPROVE WITH SYSTEM ROLE ----
  console.log("\n=== ONBOARDING APPROVE + SYSTEM ROLE ===");
  // put some form data on the onboarding submission
  await fetch(BASE + "/api/forms/onboarding/submit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ candidateId: onbId, name: "Asha Rao", email: "asha.rao@ext.test", department: "Structural", formData: { name: "Asha Rao", presentEmail: "asha.rao@company.test", department: "Structural", designation: "Structural Engineer", dateOfJoining: "2026-10-01" } }) });
  r = await api("POST", "/api/employee/approve", { submissionId: onbId, EMPNO: "EMP_FLOW_HIRE", systemRole: "JUNIOR", loginEmail: "asha.rao@company.test" });
  rec("approve creates employee + login with role", r.status === 200 && r.j?.login?.role === "JUNIOR" && !!r.j?.login?.tempPassword && !!r.j?.employee?.EMPNO,
    `login ${JSON.stringify(r.j?.login && { email: r.j.login.email, role: r.j.login.role })}`);

  const newLogin = await login("asha.rao@company.test", r.j?.login?.tempPassword);
  rec("new hire can log in with the temp password", newLogin.status === 200 && newLogin.user?.role === "JUNIOR" && newLogin.user?.department_id === "dept-structural",
    `status ${newLogin.status} dept ${newLogin.user?.department_id}`);

  // ---- EXIT CASE ----
  console.log("\n=== EXIT CASE ===");
  r = await api("PUT", "/api/exit/case/EMP_ENG_FLOW", {
    employeeName: "Flow Engineer", department: "Mechanical", lastWorkingDay: "2026-11-30", reason: "Better opportunity",
    checklist: {
      items: [{ activity: "Resignation accepted", owner: "HR", done: true, remarks: "" }],
      approvals: { "HR Representative": { name: "Flow HR", date: "2026-11-28" } },
    },
  });
  rec("open exit case + save checklist slice (items + approvals)",
    r.status === 200 && r.j?.data?.checklist?.items?.[0]?.done === true
    && r.j.data.checklist.approvals?.["HR Representative"]?.name === "Flow HR");

  r = await api("PUT", "/api/exit/case/EMP_ENG_FLOW", {
    noDues: {
      departments: { "HR Department": { cleared: true, signatory: "Flow HR" } },
      assets: { "Identity card": { returned: true }, "SIM card": { na: true, remarks: "no SIM issued" } },
      officeUse: { "Relieving letter issued": true },
    },
  });
  rec("save no-dues slice, checklist preserved",
    r.status === 200 && r.j?.data?.noDues?.departments?.["HR Department"]?.signatory === "Flow HR"
    && r.j.data.noDues.assets?.["SIM card"]?.na === true && r.j.data.noDues.officeUse?.["Relieving letter issued"] === true
    && !!r.j?.data?.checklist?.items, `checklist ${r.j?.data?.checklist?.items ? "present" : "LOST"}`);

  r = await api("PUT", "/api/exit/case/EMP_ENG_FLOW", {
    handover: {
      projects: [{ c0: "M&M Nagpur", c1: "Site A", c2: "In progress", c3: "GA drawings", c4: "S. Kulkarni", c5: "" }],
      notes: "Pending vendor drawings for HVAC.",
      approvals: { "Department head": { name: "Mech HOD", date: "2026-11-29" } },
    },
  });
  rec("save handover slice (6-col projects + notes + approval)",
    r.status === 200 && r.j?.data?.handover?.projects?.[0]?.c5 !== undefined
    && r.j.data.handover.notes?.startsWith("Pending vendor")
    && r.j.data.handover.approvals?.["Department head"]?.name === "Mech HOD");

  r = await api("GET", "/api/exit/cases");
  rec("exit cases list includes it", r.status === 200 && r.j?.data?.some(c => c.employeeId === "EMP_ENG_FLOW"));

  r = await api("PUT", "/api/exit/case/EMP_ENG_FLOW", {
    settlement: {
      lines: { "Leave encashment": { amount: "45000" }, "Notice period recovery": { amount: "15000" } },
      netPayable: "120000", modeOfPayment: "Bank transfer", resignationDate: "2026-10-15",
      deptClearance: { "HR Department": { status: "Cleared", signature: "Flow HR" } },
      approvals: { "Prepared by (HR)": { name: "Flow HR", date: "2026-11-30" } },
    },
  });
  rec("save settlement slice (resignation date + clearance + approval)",
    r.status === 200 && r.j?.data?.settlement?.netPayable === "120000"
    && r.j.data.settlement.resignationDate === "2026-10-15"
    && r.j.data.settlement.deptClearance?.["HR Department"]?.status === "Cleared");

  r = await api("PUT", "/api/exit/case/EMP_ENG_FLOW", {
    exitInterview: {
      reportingManager: "Flow Manager", interviewDate: "2026-11-20", conductedBy: "Flow HR",
      reasons: ["Better career opportunity", "Higher compensation"],
      ratings: { "Reporting manager": "Good", "HR support": "Excellent" },
      wouldRejoin: "Maybe", wouldRecommend: "Yes", hrRemarks: "Amicable exit",
    },
  });
  rec("save exit interview slice, other slices preserved",
    r.status === 200 && r.j?.data?.exitInterview?.wouldRejoin === "Maybe"
    && r.j.data.exitInterview.reasons?.length === 2
    && r.j?.data?.settlement?.netPayable === "120000" && !!r.j?.data?.checklist?.items,
    `interview ${r.j?.data?.exitInterview ? "saved" : "LOST"}`);

  // ---- IT ASSET ISSUANCE ----
  console.log("\n=== IT ASSET ISSUANCE ===");
  r = await api("GET", "/api/assets/issuance/EMP_FLOW_HIRE");
  rec("no issuance record yet -> 404", r.status === 404);

  r = await api("PUT", "/api/assets/issuance/EMP_FLOW_HIRE", {
    issuanceForm: {
      employee: { empNo: "EMP_FLOW_HIRE", employeeName: "Asha Rao", department: "Structural", officeLocation: "Navi Mumbai" },
      laptop: { makeModel: "Dell Latitude 5440", serialTag: "DL5440-77", spec: "i5 / 16GB / 512GB", os: "Windows 11", charger: "Yes", bag: "Yes", condition: "New" },
      mobile: { makeModel: "Samsung A15", imei1: "3591-77-01", sim: "Yes", condition: "New" },
      acknowledgement: { accepted: true, employeeName: "Asha Rao" },
    },
  });
  rec("save issuance form",
    r.status === 200 && r.j?.data?.issuanceForm?.laptop?.serialTag === "DL5440-77"
    && r.j.data.issuanceForm.mobile?.imei1 === "3591-77-01" && r.j.data.issuanceForm.acknowledgement?.accepted === true);

  r = await api("PUT", "/api/assets/issuance/EMP_FLOW_HIRE", {
    issuanceForm: { assetReturn: { dateOfReturn: "2026-12-01", conditionAtReturn: "Good", amountRecoverable: "0" } },
  });
  rec("issuance return block saved (replaces form JSON)",
    r.status === 200 && r.j?.data?.issuanceForm?.assetReturn?.conditionAtReturn === "Good");

  r = await api("GET", "/api/assets/issuance/EMP_FLOW_HIRE");
  rec("issuance record reads back", r.status === 200 && r.j?.data?.employeeId === "EMP_FLOW_HIRE");

  r = await api("PUT", "/api/assets/issuance/EMP_NOT_REAL", { issuanceForm: {} });
  rec("issuance rejects unknown employee -> 400", r.status === 400);

  // ---- NON-HR CANNOT ----
  console.log("\n=== RBAC ===");
  const eng = await login("flow.eng@test.local");
  const engApi = mk(eng.cookie);
  r = await engApi("GET", "/api/recruitment/candidates");
  rec("junior cannot list recruitment candidates", r.status === 403 || r.status === 401, `status ${r.status}`);
  r = await engApi("GET", "/api/exit/cases");
  rec("junior cannot list exit cases", r.status === 403 || r.status === 401, `status ${r.status}`);
  r = await engApi("PUT", "/api/assets/issuance/EMP_FLOW_HIRE", { issuanceForm: {} });
  rec("junior cannot write an issuance form", r.status === 403 || r.status === 401, `status ${r.status}`);

  console.log(`\n=== ${PASS} passed, ${FAIL} failed ===`);
  process.exit(FAIL ? 1 : 0);
}
main().catch(e => { console.error("FATAL", e); process.exit(2); });
