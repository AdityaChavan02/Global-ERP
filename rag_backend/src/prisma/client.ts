import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

(async () => {
  try {
    await prisma.$executeRawUnsafe('CREATE EXTENSION IF NOT EXISTS pg_trgm;');
  } catch (error) {
    console.error('[Prisma] Failed to initialize pg_trgm extension:', error);
  }
})();

export default prisma;