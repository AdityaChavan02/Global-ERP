require('dotenv').config();
import { PrismaClient } from '@prisma/client';
import { firebaseDocumentService } from './src/services/rag/bsCodes/firebase-document.service';

const prisma = new PrismaClient();

async function main() {
  const isCompleted = await prisma.document.count({
    where: { storagePath: { contains: 'IS_Code' }, status: 'COMPLETED' }
  });
  console.log(`[IS Code Status] Completed in DB: ${isCompleted}`);

  try {
    const bsFiles = await firebaseDocumentService.listFilesInFolder('gs://example-bucket.invalid/BS_Codes_Str');
    console.log(`[BS Codes Status] Total PDFs found in Firebase Storage (BS_Codes_Str): ${bsFiles.length}`);
  } catch (e: any) {
    console.error(`[BS Codes Status] Firebase folder check: ${e.message}`);
  }
}

main().finally(() => prisma.$disconnect());
