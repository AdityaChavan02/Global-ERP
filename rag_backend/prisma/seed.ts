import { PrismaClient } from "@prisma/client";
import * as bcrypt from "bcrypt";

const prisma = new PrismaClient();

async function main() {
    console.log("Start seeding...");

    // 1. Hash a password for our test users
    const passwordHash = await bcrypt.hash("123456", 10);

    // 2. Seed departments
    const departments = [
        { id: "Architecture", name: "Architecture", code: "ARCH" },
        { id: "HR", name: "HR", code: "HR" },
        { id: "Procurement", name: "Procurement", code: "PROC" },
        { id: "Artificial Intelligence", name: "Artificial Intelligence", code: "AI" },
    ];

    for (const d of departments) {
        await prisma.department.upsert({
            where: { id: d.id },
            update: { name: d.name, code: d.code },
            create: d,
        });
    }

    // 3. Create a test user automatically!
    const user = await prisma.user.upsert({
        where: { email: "test@example.com" },
        update: {},
        create: {
            email: "test@example.com",
            username: "Test User",
            employee_id: "EMP001",
            department_id: "Artificial Intelligence",
            password_hash: passwordHash,
        },
    });

    console.log(`Successfully created test user with email: ${user.email}`);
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
