import { PrismaClient } from "@prisma/client";
import * as bcrypt from "bcrypt";

const prisma = new PrismaClient();

async function main() {
  try {
    console.log("Seeding PMG user...");

    // First, ensure PMG department exists
    const pmgDept = await prisma.department.upsert({
      where: { name: "PMG" },
      update: {},
      create: {
        id: "dept-pmg",
        name: "PMG",
        code: "PMG",
      },
    });

    console.log("✓ PMG department ready");

    // Check if PMG user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email: "pmg@example.com" },
    });

    if (existingUser) {
      console.log(`✓ PMG user already exists: ${existingUser.email}`);
      console.log(`  Employee ID: ${existingUser.employee_id}`);
      console.log(`  Department: ${existingUser.department_id}`);
      return;
    }

    // Create PMG user
    const passwordHash = await bcrypt.hash("123456", 10);

    const pmgUser = await prisma.user.create({
      data: {
        email: "pmg@example.com",
        username: "PMG Admin",
        employee_id: "EMP-PMG-01",
        department_id: pmgDept.id,
        password_hash: passwordHash,
      },
    });

    console.log("✓ PMG user created successfully!");
    console.log(`  Email: ${pmgUser.email}`);
    console.log(`  Username: ${pmgUser.username}`);
    console.log(`  Employee ID: ${pmgUser.employee_id}`);
    console.log(`  Department ID: ${pmgUser.department_id}`);

    // Create personalization settings
    await prisma.personalization.create({
      data: {
        user_id: pmgUser.id,
        base_style: "Default",
        warm: "Default",
        enthusiastic: "Default",
        headers_and_lists: "Default",
        emoji: "Default",
        fast_answers: true,
        custom_instructions: "Personalization for PMG Admin",
        nickname: "PMG",
        occupation: "Project Manager",
        more_about_me: "PMG department access user",
        save_memories: true,
        reference_history: true,
      },
    });

    console.log("✓ Personalization settings created");

    // Create refresh token
    await prisma.refreshToken.create({
      data: {
        token: `refresh-token-EMP-PMG-01`,
        user_id: pmgUser.id,
        expires_at: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30),
      },
    });

    console.log("✓ Refresh token created");
    console.log("\n✅ PMG user seeding completed successfully!");
  } catch (error) {
    console.error("Error seeding PMG user:", error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

main();
