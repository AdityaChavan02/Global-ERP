import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const candId = 'cand_1781984284151';
  console.log('Querying candidate submissions for:', candId);
  
  const esi = await prisma.eSISubmission.findFirst({ where: { candidateId: candId } });
  const epf = await prisma.ePFSubmission.findFirst({ where: { candidateId: candId } });
  const nom = await prisma.nominationSubmission.findFirst({ where: { candidateId: candId } });
  
  console.log('ESI status:', esi ? esi.status : 'NOT FOUND');
  console.log('EPF status:', epf ? epf.status : 'NOT FOUND');
  console.log('Nomination status:', nom ? nom.status : 'NOT FOUND');
}

main()
  .catch(e => {
    console.error(e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
