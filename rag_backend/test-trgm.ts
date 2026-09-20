import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  await prisma.$executeRawUnsafe('CREATE EXTENSION IF NOT EXISTS pg_trgm;');
  const result = await prisma.$queryRawUnsafe(`SELECT name FROM "Employee" ORDER BY similarity(name, 'Rahool') DESC LIMIT 1;`);
  console.log(result);
}

main()
  .catch((e) => console.error(e))
  .finally(async () => await prisma.$disconnect());
