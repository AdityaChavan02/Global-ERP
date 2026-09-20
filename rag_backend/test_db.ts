import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  const vendors = await prisma.$queryRaw`SELECT * FROM "export_vendors" WHERE "vendorName" ILIKE '%Blue Ocean%'`;
  console.log("Blue Ocean in export_vendors:", vendors);
  
  const allVendors = await prisma.$queryRaw`SELECT * FROM "export_vendors"`;
  console.log("All export vendors:", allVendors);
  
  const otherVendors = await prisma.$queryRaw`SELECT * FROM "vendors" WHERE "company_name" ILIKE '%Blue Ocean%'`;
  console.log("Blue Ocean in vendors:", otherVendors);
}

main().catch(console.error).finally(() => prisma.$disconnect());
