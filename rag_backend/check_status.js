const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const isCodeDocs = await prisma.document.findMany({
    where: {
      storagePath: {
        startsWith: 'is_code_docs'
      }
    },
    select: {
      id: true,
      name: true,
      status: true,
    }
  });

  const total = isCodeDocs.length;
  const completed = isCodeDocs.filter(d => d.status === 'COMPLETED').length;
  const inProgress = isCodeDocs.filter(d => d.status === 'IN_PROGRESS').length;
  const failed = isCodeDocs.filter(d => d.status === 'FAILED').length;
  const pending = total - completed - inProgress - failed;

  console.log('--- IS_CODE_DOCS TRACK STATS ---');
  console.log(`Total Registered IS Code Documents in DB: ${total}`);
  console.log(`Completed: ${completed}`);
  console.log(`In Progress: ${inProgress}`);
  console.log(`Failed: ${failed}`);
  console.log(`Pending / Remaining: ${pending}`);
}

main().finally(() => prisma.$disconnect());
