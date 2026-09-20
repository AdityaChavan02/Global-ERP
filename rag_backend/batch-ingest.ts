require('dotenv').config();

import { PrismaClient } from '@prisma/client';
import { ingestionService } from './src/services/rag/isCode/ingestion.service';
import { storage } from './src/config/firebase-storage';

const prisma = new PrismaClient();

const folderPrefix = "DESIGN/SP-7/";
const batchSize = 5;

async function runBatch() {
  try {
    console.log(`[BatchIngest] Fetching list of files from Firebase Storage prefix: ${folderPrefix}`);
    const bucket = storage.bucket();
    const [files] = await bucket.getFiles({ prefix: folderPrefix });

    // Filter out directories/empty files or non-PDFs if needed.
    // Assuming all files in this folder are the SP-7 parts.
    const pdfFiles = files.filter(f => f.name.toLowerCase().endsWith('.pdf'));
    
    console.log(`[BatchIngest] Found ${pdfFiles.length} PDF files to process.`);

    if (pdfFiles.length === 0) {
      console.log("[BatchIngest] No files found. Exiting.");
      return;
    }

    // Process in batches
    for (let i = 0; i < pdfFiles.length; i += batchSize) {
      const batch = pdfFiles.slice(i, i + batchSize);
      console.log(`\n--- Processing Batch ${Math.floor(i / batchSize) + 1} of ${Math.ceil(pdfFiles.length / batchSize)} ---`);
      
      const batchPromises = batch.map(async (file) => {
        const fullGsPath = `gs://${bucket.name}/${file.name}`;
        console.log(`[BatchIngest] Preparing: ${file.name}`);
        
        // 1. Create Document record
        const doc = await prisma.document.create({
          data: {
            name: file.name.split('/').pop() || 'Unknown Document',
            storagePath: fullGsPath,
            status: 'PENDING'
          }
        });

        // 2. Create Job record
        const job = await prisma.ingestionJob.create({
          data: {
            documentId: doc.id,
            status: 'STARTED',
            progress: 0
          }
        });

        // 3. Process Document
        console.log(`[BatchIngest] Starting ingestion for Job: ${job.id} | File: ${file.name}`);
        await ingestionService.processDocument(job.id, doc.id, fullGsPath, "sp7_2026");
        console.log(`[BatchIngest] Finished ingestion for: ${file.name}`);
      });

      // Wait for the entire batch to finish before moving to the next
      await Promise.all(batchPromises);
      console.log(`--- Batch ${Math.floor(i / batchSize) + 1} completed! ---\n`);
    }

    console.log("[BatchIngest] All 100 files have been successfully ingested into Qdrant!");
  } catch (error) {
    console.error("[BatchIngest] Fatal error during batch ingestion:", error);
  } finally {
    await prisma.$disconnect();
  }
}

runBatch();
