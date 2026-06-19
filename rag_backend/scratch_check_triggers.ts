import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

async function main() {
  const triggers: any[] = await prisma.$queryRawUnsafe(`
    SELECT tgname, relname
    FROM pg_trigger
    JOIN pg_class ON pg_class.oid = pg_trigger.tgrelid
    WHERE tgisinternal = false;
  `);
  console.log("=== User Triggers ===");
  console.log(triggers);

  const constraints: any[] = await prisma.$queryRawUnsafe(`
    SELECT conname, relname, contype
    FROM pg_constraint
    JOIN pg_class ON pg_class.oid = pg_constraint.conrelid;
  `);
  console.log("=== Constraints ===");
  console.log(constraints.filter(c => c.relname.includes("export")));
}

main().catch(console.error).finally(() => prisma.$disconnect());
