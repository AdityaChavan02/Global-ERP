import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

async function main() {
  const allSubmissions = await prisma.$queryRawUnsafe("SELECT id, \"vendorEmail\", \"vendorName\" FROM export_vendor_submissions");
  console.log("Direct query submissions:", allSubmissions);
  const allVendors = await prisma.$queryRawUnsafe("SELECT id, email, \"vendorName\" FROM export_vendors");
  console.log("Direct query vendors:", allVendors);
}

main().catch(console.error).finally(() => prisma.$disconnect());
