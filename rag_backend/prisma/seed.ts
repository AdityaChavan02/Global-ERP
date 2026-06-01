import { PrismaClient } from "@prisma/client";
import * as bcrypt from "bcrypt";

const prisma = new PrismaClient();

const departmentsData = [
  { id: "dept-admin", name: "Admin", code: "ADMIN" },
  { id: "dept-hr", name: "HR", code: "HR" },


  { id: "dept-export", name: "Export", code: "EXPORT" },
];

const usersData = [
  { email: "test@example.com", username: "Test User", employee_id: "EMP001", departmentIndex: 0, designation: "General Employee" },
  { email: "hr@example.com", username: "HR Manager", employee_id: "EMP002", departmentIndex: 1, designation: "HR Manager" },
  { email: "export@example.com", username: "Export Manager", employee_id: "EMP011", departmentIndex: 2, designation: "Export Manager" },
  { id: "dept-eng", name: "Engineering", code: "ENG" },
  { id: "dept-fin", name: "Finance", code: "FIN" },
  { id: "dept-sales", name: "Sales", code: "SALES" },
  { id: "dept-marketing", name: "Marketing", code: "MKT" },
  { id: "dept-ops", name: "Operations", code: "OPS" },
  { id: "dept-support", name: "Support", code: "SUP" },
  { id: "dept-legal", name: "Legal", code: "LEGAL" },
  { id: "dept-it", name: "IT", code: "IT" },
  { id: "dept-procurement", name: "Procurement", code: "PROC" },
];

const usersData = [
  { email: "test@example.com", username: "Test User", employee_id: "EMP001", departmentIndex: 0 },
  { email: "hr@example.com", username: "HR Manager", employee_id: "EMP002", departmentIndex: 1 },
  { email: "eng1@example.com", username: "Engineer One", employee_id: "EMP003", departmentIndex: 2 },
  { email: "eng2@example.com", username: "Engineer Two", employee_id: "EMP004", departmentIndex: 2 },
  { email: "fin1@example.com", username: "Finance One", employee_id: "EMP005", departmentIndex: 3 },
  { email: "sales1@example.com", username: "Sales One", employee_id: "EMP006", departmentIndex: 4 },
  { email: "mkt1@example.com", username: "Marketing One", employee_id: "EMP007", departmentIndex: 5 },
  { email: "ops1@example.com", username: "Operations One", employee_id: "EMP008", departmentIndex: 6 },
  { email: "support1@example.com", username: "Support One", employee_id: "EMP009", departmentIndex: 7 },
  { email: "legal1@example.com", username: "Legal One", employee_id: "EMP010", departmentIndex: 8 },
  { email: "procurement@example.com", username: "Procurement Admin", employee_id: "EMP011", departmentIndex: 10 },];

const designationByDepartment: Record<string, string> = {
  Admin: "Admin Executive",
  HR: "HR Manager",
  Engineering: "Software Engineer",
  Finance: "Accountant",
  Sales: "Sales Executive",
  Marketing: "Marketing Specialist",
  Operations: "Operations Specialist",
  Support: "Support Engineer",
  Legal: "Legal Counsel",
  IT: "IT Specialist",
  Procurement: "Procurement Manager",
};

const employeeData = usersData.map((user) => {
  const departmentName = departmentsData[user.departmentIndex].name;
  return {
  EMPNO: user.employee_id,
  name: user.username,
  nationality: "Indian",
  department: departmentsData[user.departmentIndex].name,
  designation: user.designation,
  department: departmentName,
  designation: designationByDepartment[departmentName] ?? "Employee",  presentEmail: user.email,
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

  const departments = await Promise.all(
    departmentsData.map((department) =>
      prisma.department.upsert({
        where: { name: department.name },
        update: {},
        create: department,
      })
    )
  );

  const passwordHash = await bcrypt.hash("123456", 10);

  const users = await Promise.all(
    usersData.map((user) =>
      prisma.user.upsert({
        where: { email: user.email },
        update: {},
        create: {
          email: user.email,
          username: user.username,
          employee_id: user.employee_id,
          department_id: departments[user.departmentIndex].id,
          password_hash: passwordHash,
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

  console.log("Resetting auto-increment sequences for ChatSession and Message...");
  await prisma.$executeRawUnsafe(
    `SELECT setval(pg_get_serial_sequence('\"ChatSession\"', 'id'), coalesce(max(id), 0) + 1, false) FROM \"ChatSession\"`
  );
  await prisma.$executeRawUnsafe(
    `SELECT setval(pg_get_serial_sequence('\"Message\"', 'id'), coalesce(max(id), 0) + 1, false) FROM \"Message\"`
  );

  console.log("Seeding finished.");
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
