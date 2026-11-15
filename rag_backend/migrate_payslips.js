const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const stmts = [
    'ALTER TABLE "payslips" ALTER COLUMN "totalDays" TYPE double precision;',
    'ALTER TABLE "payslips" ALTER COLUMN "lopDays" TYPE double precision;',
    'ALTER TABLE "payslips" ALTER COLUMN "paidDays" TYPE double precision;',
    'ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "overtime" double precision DEFAULT 0;',
    'ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "advance" double precision DEFAULT 0;',
    'ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "otHours" double precision DEFAULT 0;',
    'ALTER TABLE "payslips" ADD COLUMN IF NOT EXISTS "hourlyRate" double precision DEFAULT 0;'
  ];
  for (const s of stmts) {
    await prisma.$executeRawUnsafe(s);
  }
  console.log("Migration executed successfully!");
}

main().catch(console.error).finally(() => prisma.$disconnect());
