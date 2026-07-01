import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

async function main() {
  const count = await prisma.document.count();
  console.log("Total documents in PG:", count);

  const docs = await prisma.document.findMany({
    take: 20,
    orderBy: { createdAt: 'desc' }
  });

  console.log("Recent documents:");
  docs.forEach((d: any) => {
    console.log(`- ID: ${d.id}, Name: ${d.name}, Status: ${d.status}, storagePath: ${d.storagePath}, totalChunks: ${d.totalChunks}`);
  });
}

main().catch(console.error).finally(() => prisma.$disconnect());
