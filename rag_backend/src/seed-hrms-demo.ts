import { PrismaClient, Role } from "@prisma/client";
import * as bcrypt from "bcrypt";
import { DEFAULT_ORG_ID } from "./config/defaultOrg";

const prisma = new PrismaClient();

async function main() {
  const hashedPassword = await bcrypt.hash("password123", 10);

  await prisma.department.upsert({
    where: { organizationId_id: { organizationId: DEFAULT_ORG_ID, id: "dept-admin" } },
    update: { name: "Admin", code: "ADM" },
    create: { id: "dept-admin", name: "Admin", code: "ADM" },
  });

  await prisma.department.upsert({
    where: { organizationId_id: { organizationId: DEFAULT_ORG_ID, id: "dept-hr" } },
    update: { name: "HR", code: "HR" },
    create: { id: "dept-hr", name: "HR", code: "HR" },
  });

  const mgr = await prisma.employee.upsert({
    where: { EMPNO: "EMP-1001" },
    update: {},
    create: {
      EMPNO: "EMP-1001",
      name: "Ananya Rao",
      designation: "Engineering Manager",
      department: "Engineering",
      presentEmail: "ananya.rao@example.test",
      presentMobile: "9876500001",
      dateOfJoining: new Date("2022-03-14"),
      employmentType: "PERMANENT",
      status: "ACTIVE",
      gender: "FEMALE",
      aadhaar: "234567890123",
      panNo: "BNZAA2318J",
    },
  });

  await prisma.employee.upsert({
    where: { EMPNO: "EMP-1002" },
    update: {},
    create: {
      EMPNO: "EMP-1002",
      name: "Karthik Iyer",
      designation: "Software Engineer",
      department: "Engineering",
      presentEmail: "karthik.iyer@example.test",
      presentMobile: "9876500002",
      dateOfJoining: new Date("2024-07-01"),
      employmentType: "PROBATION",
      status: "ACTIVE",
      gender: "MALE",
      probationEndDate: new Date("2025-01-01"),
      reportingManagerId: "EMP-1001",
      aadhaar: "345678901234",
      panNo: "CPZAB3429K",
    },
  });

  await prisma.employee.upsert({
    where: { EMPNO: "EMP-1003" },
    update: {},
    create: {
      EMPNO: "EMP-1003",
      name: "Priya Menon",
      designation: "HR Business Partner",
      department: "Human Resources",
      presentEmail: "priya.menon@example.test",
      presentMobile: "9876500003",
      dateOfJoining: new Date("2021-11-05"),
      employmentType: "PERMANENT",
      status: "ACTIVE",
      gender: "FEMALE",
    },
  });

  await prisma.employee.upsert({
    where: { EMPNO: "EMP-0999" },
    update: {},
    create: {
      EMPNO: "EMP-0999",
      name: "Rohan Deshpande",
      designation: "Sales Associate",
      department: "Sales",
      presentEmail: "rohan.deshpande@example.test",
      dateOfJoining: new Date("2019-06-10"),
      employmentType: "PERMANENT",
      status: "EXITED",
      exitDate: new Date("2026-05-01"),
    },
  });

  const hrUser = await prisma.user.upsert({
    where: { organizationId_email: { organizationId: DEFAULT_ORG_ID, email: "hr@example.com" } },
    update: { password_hash: hashedPassword, role: Role.HR, department_id: "dept-hr" },
    create: {
      email: "hr@example.com",
      username: "HR User",
      password_hash: hashedPassword,
      employee_id: "EMP-1003",
      department_id: "dept-hr",
      role: Role.HR,
    },
  });

  const managerUser = await prisma.user.upsert({
    where: { organizationId_email: { organizationId: DEFAULT_ORG_ID, email: "manager@example.com" } },
    update: { password_hash: hashedPassword, role: Role.EMPLOYEE },
    create: {
      email: "manager@example.com",
      username: "Ananya Rao",
      password_hash: hashedPassword,
      employee_id: "EMP-1001",
      department_id: "dept-admin",
      role: Role.EMPLOYEE,
    },
  });

  await prisma.notification.upsert({
    where: { recipientEmployeeId_dedupeKey: { recipientEmployeeId: "EMP-1001", dedupeKey: "demo:welcome" } },
    update: {},
    create: {
      recipientEmployeeId: "EMP-1001",
      type: "info",
      title: "Welcome to the new HR System",
      body: "Employee Master and notifications are live in Phase 1.",
      dedupeKey: "demo:welcome",
    },
  });

  console.log("Seeded HRMS demo data.");
  console.log("HR login:      hr@example.com / password123");
  console.log("Manager login: manager@example.com / password123");
  console.log({ mgr: mgr.EMPNO, hrUser: hrUser.email, managerUser: managerUser.email });
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error("Seed error:", e);
    await prisma.$disconnect();
    process.exit(1);
  });
