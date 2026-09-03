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
  { email: "flow.ceo@test.local", username: "Flow CEO", employee_id: "EMP_FLOW_CEO", department_id: "dept-structural", role: "MANAGEMENT" as const },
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
  await prisma.employee.deleteMany({ where: { EMPNO: { in: [HIRE_EMPNO, "EMP_HIRE_FLOW2"] } } });
  await prisma.user.deleteMany({ where: { email: { in: [HIRE_LOGIN_EMAIL, "nikhil.bose@company.test"] } } });
  const cands = await prisma.recruitmentCandidate.findMany({ where: { email: { in: TEST_CANDIDATE_EMAILS } }, select: { id: true, onboardingCandidateId: true } });
  const onbIds = cands.map((c) => c.onboardingCandidateId).filter(Boolean) as string[];
  await prisma.recruitmentCandidate.deleteMany({ where: { id: { in: cands.map((c) => c.id) } } }); // cascades rounds + submissions
  if (onbIds.length) await prisma.onboardingSubmission.deleteMany({ where: { id: { in: onbIds } } });

  for (const l of LOGINS) {
    await prisma.user.upsert({
      where: { email: l.email },
      update: { username: l.username, department_id: l.department_id, role: l.role, password_hash: pw, is_ceo: l.email.includes("ceo") },
      create: { ...l, password_hash: pw, is_ceo: l.email.includes("ceo") },
    });
  }

  // Employee rows for both logins so notifications / reminders (keyed by
  // EMPNO via loadEmployeeContext) work.
  await prisma.employee.upsert({
    where: { EMPNO: "EMP_FLOW_HR" },
    update: {},
    create: { EMPNO: "EMP_FLOW_HR", name: "Flow HR", department: "HR", presentEmail: "flow.hr@test.local" },
  });
  await prisma.employee.upsert({
    where: { EMPNO: "EMP_FLOW_ENG" },
    update: {},
    create: { EMPNO: "EMP_FLOW_ENG", name: "Flow Engineer", department: "Structural", presentEmail: "flow.eng@test.local" },
  });
  await prisma.employee.upsert({
    where: { EMPNO: "EMP_FLOW_CEO" },
    update: {},
    create: { EMPNO: "EMP_FLOW_CEO", name: "Flow CEO", department: "Structural", presentEmail: "flow.ceo@test.local" },
  });

  // hiring-pipeline artefacts
  await prisma.agreement.deleteMany({ where: { candidateEmail: { contains: "@ext.test" } } });
  await prisma.offerLetter.deleteMany({ where: { candidate_email: { contains: "@ext.test" } } });
  await prisma.onboardingSubmission.deleteMany({ where: { email: { contains: "@ext.test" } } });
  await prisma.recruitmentCandidate.deleteMany({ where: { email: { contains: "@ext.test" } } });

  // a spread of notifications across categories for the panel
  await prisma.notification.deleteMany({ where: { recipientEmployeeId: "EMP_FLOW_HR" } });
  const seedNotifs = [
    { type: "channel_mention", title: "You were mentioned", body: "in #design by Flow Eng", relatedEntityType: "channel_message" },
    { type: "leave_approval_pending", title: "Leave request to approve", body: "Flow Eng, 3 days CL", relatedEntityType: "hr_leave_applications", relatedEntityId: "la_seed", requiresAction: true },
    { type: "task_assigned", title: "Task assigned to you", body: "Review the GA drawings", relatedEntityType: "task", relatedEntityId: "task_seed" },
    { type: "statutory_data_missing", title: "Statutory data missing", body: "PAN not on file for 2 employees" },
  ];
  for (const [i, n] of seedNotifs.entries()) {
    await prisma.notification.create({
      data: { recipientEmployeeId: "EMP_FLOW_HR", severity: "info", dedupeKey: `seed:${i}`, requiresAction: false, ...n },
    });
  }
  await prisma.reminder.deleteMany({ where: { ownerEmpno: "EMP_FLOW_HR" } });

  // auto-created tasks from a prior hiring / approval run
  await prisma.task.deleteMany({
    where: { autoKind: { not: null }, createdBy: { in: ["EMP_FLOW_HR", "EMP_FLOW_ENG", "EMP_FLOW_CEO"] } },
  });

  console.log("seed-flow-test: departments + flow.hr/flow.eng logins + EMP_FLOW_HR + 4 notifications, artefacts cleaned");
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
