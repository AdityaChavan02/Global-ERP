// Seed for flow-test-hr-modules.mjs and the other flow tests. Scratch DB
// only (:55432). Idempotent and self-cleaning so the flow tests are
// re-runnable: it removes the artefacts a prior run created (the hired
// employee, its login, the exit case, the test candidates) and re-seeds the
// two fixed logins the tests authenticate as.
//
//   DATABASE_URL=postgresql://postgres:test@localhost:55432/hrms_test \
//   DIRECT_URL=$DATABASE_URL npx tsx prisma/seed-flow-test.ts

import { PrismaClient } from "@prisma/client";
import * as bcrypt from "bcrypt";

const prisma = new PrismaClient();

const DEPARTMENTS = [
  { id: "dept-hr", name: "HR", code: "HR" },
  { id: "dept-structural", name: "Structural", code: "STRUCT" },
  { id: "dept-mechanical", name: "Mechanical", code: "MECH" },
];

const LOGINS = [
  { email: "flow.hr@test.local", username: "Flow HR", employee_id: "EMP_FLOW_HR", department_id: "dept-hr", role: "HR" as const },
  { email: "flow.eng@test.local", username: "Flow Engineer", employee_id: "EMP_FLOW_ENG", department_id: "dept-structural", role: "JUNIOR" as const },
];

// artefacts a flow-test run leaves behind
const HIRE_EMPNO = "EMP_FLOW_HIRE";
const EXIT_EMPNO = "EMP_ENG_FLOW";
const HIRE_LOGIN_EMAIL = "asha.rao@company.test";
const TEST_CANDIDATE_EMAILS = ["asha.rao@ext.test"];

async function main() {
  const pw = await bcrypt.hash("test1234", 10);

  for (const d of DEPARTMENTS) {
    await prisma.department.upsert({ where: { id: d.id }, update: { name: d.name, code: d.code }, create: d });
  }

  // clean prior-run artefacts (order: children first)
  await prisma.exitCase.deleteMany({ where: { employeeId: EXIT_EMPNO } });
  await prisma.assetAssignment.deleteMany({ where: { employeeId: HIRE_EMPNO } }).catch(() => {});
  await prisma.employee.deleteMany({ where: { EMPNO: { in: [HIRE_EMPNO] } } });
  await prisma.user.deleteMany({ where: { email: HIRE_LOGIN_EMAIL } });
  const cands = await prisma.recruitmentCandidate.findMany({ where: { email: { in: TEST_CANDIDATE_EMAILS } }, select: { id: true, onboardingCandidateId: true } });
  const onbIds = cands.map((c) => c.onboardingCandidateId).filter(Boolean) as string[];
  await prisma.recruitmentCandidate.deleteMany({ where: { id: { in: cands.map((c) => c.id) } } }); // cascades rounds + submissions
  if (onbIds.length) await prisma.onboardingSubmission.deleteMany({ where: { id: { in: onbIds } } });

  for (const l of LOGINS) {
    await prisma.user.upsert({
      where: { email: l.email },
      update: { username: l.username, department_id: l.department_id, role: l.role, password_hash: pw },
      create: { ...l, password_hash: pw },
    });
  }

  console.log("seed-flow-test: departments + flow.hr@test.local + flow.eng@test.local (pw test1234), artefacts cleaned");
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
