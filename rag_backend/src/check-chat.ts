import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function checkChat() {
  console.log('=== Chat Sessions ===');
  const sessions = await prisma.chatSession.findMany({
    include: { messages: true }
  });
  console.log(`Found ${sessions.length} chat sessions`);
  console.log(JSON.stringify(sessions, null, 2));
  
  await prisma.$disconnect();
}

checkChat().catch(console.error);
