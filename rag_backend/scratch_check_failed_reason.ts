process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
require('dotenv').config();
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const failedDocs = await prisma.document.findMany({
    where: { storagePath: { startsWith: 'is_code_docs' }, status: 'FAILED' },
    take: 10,
    include: { jobs: true }
  });
  console.log(`Found ${failedDocs.length} sample failed docs:`);
  for (const doc of failedDocs) {
    console.log(`Doc ID: ${doc.id} | Name: ${doc.name} | Path: ${doc.storagePath} | Status: ${doc.status}`);
    console.log(`Jobs (${doc.jobs.length}):`, doc.jobs);
  }
}

main().finally(() => prisma.$disconnect());
