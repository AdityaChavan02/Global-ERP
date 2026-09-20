// Seeds a CEO account for testing the onboarding / approval / asset flows.
//
// The CEO is a MANAGEMENT user with is_ceo = true: signs employment
// agreements, gets company-wide visibility, is the second approver on the
// onboarding pipeline. This script also seeds a matching Employee row so
// notifications / reminders / approvals that key off EMPNO work.
//
// RUN LOCALLY ONLY. rag_backend/.env points at PROD Supabase - never run
// this against it. Point DATABASE_URL + DIRECT_URL at your local DB first:
//
//   # scratch container (docs/official/RUNBOOK.md section 3), or the
//   # persistent local stack db (localhost:5433)
//   DATABASE_URL=postgresql://postgres:postgres@localhost:55432/postgres \
//   DIRECT_URL=$DATABASE_URL \
//   npx tsx prisma/seed-ceo.ts
//
// Idempotent: safe to re-run. Login after seeding:
//   email    ceo@example.com
//   password Ceo@12345

import { PrismaClient } from "@prisma/client";
import * as bcrypt from "bcrypt";

const prisma = new PrismaClient();

const CEO_EMAIL = "ceo@example.com";
const CEO_EMPNO = "EMP_CEO_01";
const CEO_PASSWORD = "Ceo@12345";

async function main() {
  if (/supabase\.co|supabase\.com|pooler\.supabase/.test(process.env.DATABASE_URL ?? "")) {
    throw new Error(
      "DATABASE_URL looks like prod Supabase. Refusing to seed. Point it at a local DB first.",
    );
  }

  // Admin department must exist for CEO visibility / RLS helpers. Most
  // seeds create it; upsert defensively.
  await prisma.department.upsert({
    where: { id: "dept-admin" },
    update: { name: "Admin", code: "ADMIN" },
    create: { id: "dept-admin", name: "Admin", code: "ADMIN" },
  });

  const passwordHash = await bcrypt.hash(CEO_PASSWORD, 10);

  const user = await prisma.user.upsert({
    where: { email: CEO_EMAIL },
    update: {
      username: "Chief Executive Officer",
      department_id: "dept-admin",
      role: "MANAGEMENT",
      is_ceo: true,
      password_hash: passwordHash,
    },
    create: {
      email: CEO_EMAIL,
      employee_id: CEO_EMPNO,
      username: "Chief Executive Officer",
      department_id: "dept-admin",
      role: "MANAGEMENT",
      is_ceo: true,
      password_hash: passwordHash,
    },
  });

  await prisma.employee.upsert({
    where: { EMPNO: CEO_EMPNO },
    update: {
      name: "Chief Executive Officer",
      department: "Admin",
      designation: "Chief Executive Officer",
      grade: "EXEC",
      status: "ACTIVE",
      employmentType: "PERMANENT",
      presentEmail: CEO_EMAIL,
    },
    create: {
      EMPNO: CEO_EMPNO,
      name: "Chief Executive Officer",
      department: "Admin",
      designation: "Chief Executive Officer",
      grade: "EXEC",
      status: "ACTIVE",
      employmentType: "PERMANENT",
      dateOfJoining: new Date("2020-01-01"),
      presentEmail: CEO_EMAIL,
      presentMobile: "0000000000",
    },
  });

  console.log(
    `seed-ceo: user id ${user.id} (${CEO_EMAIL}) role MANAGEMENT is_ceo=true, employee ${CEO_EMPNO}.\n` +
      `Login: ${CEO_EMAIL} / ${CEO_PASSWORD}`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
