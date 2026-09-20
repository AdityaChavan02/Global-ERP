import { PrismaClient } from "@prisma/client";
import * as bcrypt from "bcrypt";

const prisma = new PrismaClient();

async function main() {
  try {
    console.log("Seeding Procurement user...");

    // First, ensure Procurement department exists
    const procurementDept = await prisma.department.upsert({
      where: { name: "Procurement" },
      update: {},
      create: {
        id: "dept-procurement",
        name: "Procurement",
        code: "PROC",
      },
    });

    console.log("✓ Procurement department ready");

    // Check if procurement user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email: "procurement@example.com" },
    });

    if (existingUser) {
      console.log(`✓ Procurement user already exists: ${existingUser.email}`);
      console.log(`  Employee ID: ${existingUser.employee_id}`);
      console.log(`  Department: ${existingUser.department_id}`);
      return;
    }

    // Create procurement user
    const passwordHash = await bcrypt.hash("123456", 10);

    const procurementUser = await prisma.user.create({
      data: {
        email: "procurement@example.com",
        username: "Procurement Admin",
        employee_id: "EMP012",
        department_id: procurementDept.id,
        password_hash: passwordHash,
      },
    });

    console.log("✓ Procurement user created successfully!");
    console.log(`  Email: ${procurementUser.email}`);
    console.log(`  Username: ${procurementUser.username}`);
    console.log(`  Employee ID: ${procurementUser.employee_id}`);
    console.log(`  Department ID: ${procurementUser.department_id}`);

    // Create personalization settings
    await prisma.personalization.create({
      data: {
        user_id: procurementUser.id,
        base_style: "Default",
        warm: "Default",
        enthusiastic: "Default",
        headers_and_lists: "Default",
        emoji: "Default",
        fast_answers: true,
        custom_instructions: "Personalization for Procurement Admin",
        nickname: "Procurement",
        occupation: "Procurement Manager",
        more_about_me: "Procurement department access user",
        save_memories: true,
        reference_history: true,
      },
    });

    console.log("✓ Personalization settings created");

    // Create refresh token
    await prisma.refreshToken.create({
      data: {
        token: `refresh-token-EMP012`,
        user_id: procurementUser.id,
        expires_at: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30),
      },
    });

    console.log("✓ Refresh token created");
    console.log("\n✅ Procurement user seeding completed successfully!");
  } catch (error) {
    console.error("Error seeding procurement user:", error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

main();
