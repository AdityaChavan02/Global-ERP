import { PrismaClient } from "@prisma/client";
import * as bcrypt from "bcrypt";

const prisma = new PrismaClient();

async function main() {
  const hashedPassword = await bcrypt.hash("password123", 10);

  // Ensure dept-fin exists
  await prisma.department.upsert({
    where: { id: "dept-fin" },
    update: { name: "Finance", code: "FIN" },
    create: { id: "dept-fin", name: "Finance", code: "FIN" },
  });

  // Upsert finance@example.com user
  const financeUser = await prisma.user.upsert({
    where: { email: "finance@example.com" },
    update: {
      department_id: "dept-fin",
      password_hash: hashedPassword,
      username: "Finance Manager",
    },
    create: {
      email: "finance@example.com",
      username: "Finance Manager",
      password_hash: hashedPassword,
      employee_id: "EMP_FIN_01",
      department_id: "dept-fin",
    },
  });

  console.log("✅ Finance user configured successfully:", financeUser);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error("❌ Error configuring finance user:", e);
    await prisma.$disconnect();
  });
