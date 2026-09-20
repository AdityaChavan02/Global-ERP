import { config } from 'dotenv';
config();

import { PrismaClient } from '@prisma/client';
import { ingestionService } from './src/services/rag/isCode/ingestion.service';

const prisma = new PrismaClient();
const documentPath = "gs://example-bucket.invalid/DESIGN/IS CODE 2/CODE FOR CALC/875_1 Dead loads.pdf";

async function run() {
  try {
    console.log(`Starting ingestion for: ${documentPath}`);
    
    // Create Document record
    const doc = await prisma.document.create({
      data: {
        name: documentPath.split('/').pop() || 'Unknown Document',
        storagePath: documentPath,
        status: 'PENDING'
      }
    });

    // Create Job record
    const job = await prisma.ingestionJob.create({
      data: {
        documentId: doc.id,
        status: 'STARTED',
        progress: 0
      }
    });

    console.log(`Created Job ID: ${job.id}`);
    
    // Run pipeline synchronously for the script so it doesn't exit prematurely
    await ingestionService.processDocument(job.id, doc.id, documentPath, "is_code");
    
    console.log("Ingestion fully completed!");
  } catch (error) {
    console.error("Failed to start ingestion:", error);
  }
}

run();

