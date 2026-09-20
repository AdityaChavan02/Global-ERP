import { PrismaClient } from "@prisma/client";
import * as bcrypt from "bcrypt";
import { DEFAULT_ORG_ID } from "../src/config/defaultOrg";

const prisma = new PrismaClient();

// Every department gets one full-access login: the department's own name,
// lowercased, as both email local-part and username (e.g. HR -> hr@erp.local
// / "hr"), password 123456. This covers the original department list plus
// the extra design sub-department HODs (architecture/structural/mechanical/
// electrical/plumbing) and "delivery" (referenced by authController's
// post-login redirect but never actually seeded before) so every department
// has a real, working login - see docs/reference/local-server-setup.md for
// why this schema needs an explicit Organization row at all (single-tenant
// deployment of a multi-tenant-shaped schema).
const departmentsData = [
  { id: "dept-admin", name: "Admin", code: "ADMIN" },
  { id: "dept-hr", name: "HR", code: "HR" },
  { id: "dept-export", name: "Export", code: "EXPORT" },
  { id: "dept-eng", name: "Engineering", code: "ENG" },
  { id: "dept-fin", name: "Finance", code: "FIN" },
  { id: "dept-sales", name: "Sales", code: "SALES" },
  { id: "dept-marketing", name: "Marketing", code: "MKT" },
  { id: "dept-ops", name: "Operations", code: "OPS" },
  { id: "dept-support", name: "Support", code: "SUP" },
  { id: "dept-legal", name: "Legal", code: "LEGAL" },
  { id: "dept-it", name: "IT", code: "IT" },
  { id: "dept-procurement", name: "Procurement", code: "PROC" },
  { id: "dept-structural", name: "Structural", code: "STRUCT" },
  { id: "dept-pmg", name: "PMG", code: "PMG" },
  { id: "dept-delivery", name: "Delivery", code: "DELIVERY" },
  { id: "dept-architecture", name: "Architecture", code: "ARCH" },
  { id: "dept-mechanical", name: "Mechanical", code: "MECH" },
  { id: "dept-electrical", name: "Electrical", code: "ELEC" },
  { id: "dept-plumbing", name: "Plumbing", code: "PLUMB" },
];

function loginSlug(deptName: string): string {
  return deptName.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

// Role.HR is a real, checked role (see Frontend's isHr(): role === "HR" &&
// department_id === "dept-hr") that unlocks the actual HR admin portal -
// Recruitment Tracker, Forms & Logs, etc. Giving the hr@erp.local account
// role: "ADMIN" instead (as every other department got, for broad test
// access) meant it satisfied no HR-gated check and only ever saw the
// generic "My HR" self-service section every login sees regardless of role.
const ROLE_OVERRIDE_BY_DEPT: Record<string, "HR"> = {
  "dept-hr": "HR",
};

const usersData = departmentsData.map((dept, departmentIndex) => ({
  email: `${loginSlug(dept.name)}@erp.local`,
  username: loginSlug(dept.name),
  employee_id: `ADM-${dept.code}`,
  departmentIndex,
  role: (ROLE_OVERRIDE_BY_DEPT[dept.id] ?? "ADMIN") as "HR" | "ADMIN",
  is_ceo: false,
}));

// The director / CEO-equivalent login - see the Role.DIRECTOR comment in
// schema.prisma for how this interacts with role === MANAGEMENT checks
// elsewhere. Attached to dept-admin so a normal department dashboard is
// still available; CEO-gated views key off is_ceo, not department_id.
const directorUser = {
  email: "director@erp.local",
  username: "director",
  employee_id: "DIRECTOR-01",
  departmentIndex: 0, // dept-admin
  role: "DIRECTOR" as const,
  is_ceo: true,
};

const designationByDepartment: Record<string, string> = {
  Admin: "Admin Executive",
  HR: "HR Manager",
  Export: "Export Manager",
  Engineering: "Software Engineer",
  Finance: "Accountant",
  Sales: "Sales Executive",
  Marketing: "Marketing Specialist",
  Operations: "Operations Specialist",
  Support: "Support Engineer",
  Legal: "Legal Counsel",
  IT: "IT Specialist",
  Procurement: "Procurement Manager",
  Structural: "Structural Engineer",
  PMG: "PMG Manager",
  Delivery: "Delivery Head",
  Architecture: "Architecture HOD",
  Mechanical: "Mechanical HOD",
  Electrical: "Electrical HOD",
  Plumbing: "Plumbing & FF HOD",
};

const allUsersData = [...usersData, directorUser];

const employeeData = allUsersData.map((user) => {
  const departmentName = departmentsData[user.departmentIndex].name;
  return {
    EMPNO: user.employee_id,
    name: user.username,
    nationality: "Indian",
    department: departmentName,
    designation: designationByDepartment[departmentName] ?? "Employee",
    presentEmail: user.email,
    emergencyContactPerson: "Family Member",
    emergencyMobile: "9999999999",
    family: [{ name: "Spouse", relation: "Spouse" }],
    education: [{ qualification: "Bachelor's Degree", year: "2022" }],
    training: [{ course: "Orientation", year: "2024" }],
    employment: [{ organisation: "Previous Co", role: "Intern" }],
    languages: [{ language: "English", fluency: "Fluent" }],
    references: [{ name: "Ref One", contact: "ref@example.com" }],
    created_at: new Date(),
  };
});

function buildSubmission(type: string, index: number, candidateId: string) {
  return {
    id: `${type}-sample-${index}`,
    candidateId,
    name: `Candidate ${index}`,
    email: `candidate${index}@example.com`,
    formData: {
      sampleField: `${type} data ${index}`,
      candidateId,
    },
    status: "Pending",
  };
}

function buildOnboardingSubmission(index: number) {
  return {
    id: `onboarding-sample-${index}`,
    name: `Candidate ${index}`,
    email: `candidate${index}@example.com`,
    department: index === 1 ? "HR" : "Engineering",
    formData: {
      position: "HR Coordinator",
      startDate: "2026-06-01",
      salary: "50000",
    },
    status: "Pending",
  };
}

async function main() {
  console.log("Start seeding...");

  // Must exist before ANY other model's organizationId default("default-org")
  // FK can resolve - see docs/reference/local-server-setup.md.
  await prisma.organization.upsert({
    where: { id: DEFAULT_ORG_ID },
    update: {},
    create: {
      id: DEFAULT_ORG_ID,
      name: "Default Organization",
      slug: "default",
    },
  });

  const departments = await Promise.all(
    departmentsData.map((department) =>
      prisma.department.upsert({
        where: { organizationId_id: { organizationId: DEFAULT_ORG_ID, id: department.id } },
        update: {},
        create: department,
      })
    )
  );

  const passwordHash = await bcrypt.hash("123456", 10);

  const users = await Promise.all(
    allUsersData.map((user) =>
      prisma.user.upsert({
        where: { organizationId_email: { organizationId: DEFAULT_ORG_ID, email: user.email } },
        update: {
          employee_id: user.employee_id,
          department_id: departmentsData[user.departmentIndex]?.id,
          password_hash: passwordHash,
          role: user.role,
          is_ceo: user.is_ceo,
        },
        create: {
          email: user.email,
          username: user.username,
          employee_id: user.employee_id,
          department_id: departmentsData[user.departmentIndex]?.id,
          password_hash: passwordHash,
          role: user.role,
          is_ceo: user.is_ceo,
        },
      })
    )
  );


  await Promise.all(
    users.map((user, index) =>
      prisma.personalization.upsert({
        where: { user_id: user.id },
        update: {},
        create: {
          user_id: user.id,
          base_style: "Default",
          warm: "Default",
          enthusiastic: "Default",
          headers_and_lists: "Default",
          emoji: "Default",
          fast_answers: true,
          custom_instructions: `Personalization for ${user.username}`,
          nickname: user.username.split(" ")[0],
          occupation: index === 1 ? "HR" : "Employee",
          more_about_me: "Seeded user data.",
          save_memories: true,
          reference_history: true,
        },
      })
    )
  );

  await Promise.all(
    users.map((user) =>
      prisma.refreshToken.upsert({
        where: { token: `refresh-token-${user.employee_id}` },
        update: {},
        create: {
          token: `refresh-token-${user.employee_id}`,
          user_id: user.id,
          expires_at: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30),
        },
      })
    )
  );

  const chatSessions = await Promise.all(
    users.map((user, index) =>
      prisma.chatSession.upsert({
        where: { id: index + 1 },
        update: {},
        create: {
          id: index + 1,
          user_id: user.id,
          department_id: departments[index % departments.length].id,
          title: `Chat session ${index + 1}`,
          status: "active",
        },
      })
    )
  );

  await Promise.all(
    chatSessions.map((session, index) =>
      prisma.message.upsert({
        where: { id: index + 1 },
        update: {},
        create: {
          id: index + 1,
          session_id: session.id,
          role: index % 2 === 0 ? "user" : "assistant",
          content: { text: `Sample message ${index + 1}` },
        },
      })
    )
  );

  await Promise.all(
    employeeData.map((employee) =>
      prisma.employee.upsert({
        where: { EMPNO: employee.EMPNO },
        update: {},
        create: employee,
      })
    )
  );

  await Promise.all(
    Array.from({ length: 10 }, (_, index) =>
      prisma.onboardingSubmission.upsert({
        where: { id: `onboarding-sample-${index + 1}` },
        update: {},
        create: buildOnboardingSubmission(index + 1),
      })
    )
  );

  await Promise.all(
    Array.from({ length: 10 }, (_, index) =>
      prisma.eSISubmission.upsert({
        where: { id: `esi-sample-${index + 1}` },
        update: {},
        create: {
          ...buildSubmission("esi", index + 1, `CAND00${index + 1}`),
          formData: {
            employeeContribution: "1.75%",
            employerContribution: "4.75%",
          },
        },
      })
    )
  );

  await Promise.all(
    Array.from({ length: 10 }, (_, index) =>
      prisma.ePFSubmission.upsert({
        where: { id: `epf-sample-${index + 1}` },
        update: {},
        create: {
          ...buildSubmission("epf", index + 1, `CAND00${index + 1}`),
          formData: {
            uan: `1234567890${index}`,
            nomination: "Spouse",
          },
        },
      })
    )
  );

  await Promise.all(
    Array.from({ length: 10 }, (_, index) =>
      prisma.nominationSubmission.upsert({
        where: { id: `nomination-sample-${index + 1}` },
        update: {},
        create: {
          ...buildSubmission("nomination", index + 1, `CAND00${index + 1}`),
          formData: {
            nomineeName: "Spouse",
            relationship: "Wife",
            sharePercentage: "100%",
          },
        },
      })
    )
  );

  const initialProjects = [
    { srNo: 1, projectId: "1002", projectName: "CEAT Nagpur", architecture: 51, structural: 164, mechanical: 141, electrical: 74, pheFf: 15, totalDrawings: 445 },
    { srNo: 2, projectId: "1007", projectName: "M&M Nagpur", architecture: 27, structural: 39, mechanical: 30, electrical: 75, pheFf: 20, totalDrawings: 191 },
    { srNo: 3, projectId: "1006", projectName: "M&M Chakan", architecture: 16, structural: 28, mechanical: 7, electrical: 35, pheFf: 16, totalDrawings: 102 },
    { srNo: 4, projectId: "1008", projectName: "Prologis KV", architecture: 22, structural: 45, mechanical: 18, electrical: 30, pheFf: 12, totalDrawings: 127 },
  ];

  console.log("Seeding PMG Projects...");
  for (const p of initialProjects) {
    await prisma.pmgProject.upsert({
      where: { projectId: p.projectId },
      update: {},
      create: p,
    });
  }

  console.log("Resetting auto-increment sequences for ChatSession and Message...");
  await prisma.$executeRawUnsafe(
    `SELECT setval(pg_get_serial_sequence('\"ChatSession\"', 'id'), coalesce(max(id), 0) + 1, false) FROM \"ChatSession\"`
  );
  await prisma.$executeRawUnsafe(
    `SELECT setval(pg_get_serial_sequence('\"Message\"', 'id'), coalesce(max(id), 0) + 1, false) FROM \"Message\"`
  );

  console.log("Seeding finished.");
  console.log("");
  console.log("Logins (all password 123456):");
  for (const u of allUsersData) {
    console.log(`  ${u.email}${u.is_ceo ? "  (director / CEO)" : ""}`);
  }
}


main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
