import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  // Get admin department
  const adminDept = await prisma.department.findUnique({
    where: { name: "Admin" },
    include: { users: true, chat_sessions: true },
  });

  console.log("=== ADMIN DEPARTMENT ===");
  console.log(JSON.stringify(adminDept, null, 2));

  // Get test user with department
  const testUser = await prisma.user.findUnique({
    where: { email: "test@example.com" },
    include: { department: true, chat_sessions: true, personalization: true },
  });

  console.log("\n=== TEST USER ===");
  console.log(JSON.stringify(testUser, null, 2));

  // Get all departments
  const allDepts = await prisma.department.findMany({
    include: { users: true },
  });

  console.log("\n=== ALL DEPARTMENTS ===");
  console.log(JSON.stringify(allDepts, null, 2));
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
  });
