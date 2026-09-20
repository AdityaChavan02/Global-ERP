require('dotenv').config();

import { PrismaClient } from '@prisma/client';
import { ingestionService } from './src/services/rag/isCode/ingestion.service';
import { storage } from './src/config/firebase-storage';

const prisma = new PrismaClient();

// TODO: Replace these with the actual 5 folder prefixes in your Firebase Storage
// e.g., if you have "DESIGN/SP-7/", "DESIGN/SP-8/", etc.
const TARGET_FOLDERS = [
  "FOLDER_1/",
  "FOLDER_2/",
  "FOLDER_3/",
  "FOLDER_4/",
  "FOLDER_5/"
];

const batchSize = 5;

async function runMultiFolderBatch() {
  try {
    const bucket = storage.bucket();

    for (const folderPrefix of TARGET_FOLDERS) {
      // Derive collection name from folder prefix (e.g. "DESIGN/FOLDER_1/" -> "folder_1")
      // You can also change this logic to use a strict mapping dictionary if desired.
      const collectionName = folderPrefix.split('/').filter(p => p).pop()?.toLowerCase().replace(/[^a-z0-9_]/g, '_') || 'default_collection';

      console.log(`\n======================================================`);
      console.log(`[BatchIngest] Starting processing for folder: ${folderPrefix}`);
      console.log(`[BatchIngest] Target Qdrant Collection: ${collectionName}`);
      console.log(`======================================================\n`);

      const [files] = await bucket.getFiles({ prefix: folderPrefix });

      // Filter out directories/empty files or non-PDFs
      const pdfFiles = files.filter(f => f.name.toLowerCase().endsWith('.pdf'));
      console.log(`[BatchIngest] Found ${pdfFiles.length} PDF files in ${folderPrefix}`);

      if (pdfFiles.length === 0) {
        console.log(`[BatchIngest] No files found in ${folderPrefix}. Skipping to next...`);
        continue;
      }

      // Check which files have already been ingested successfully
      const existingDocs = await prisma.document.findMany({
        where: {
          storagePath: {
            in: pdfFiles.map(f => `gs://${bucket.name}/${f.name}`)
          },
          status: 'COMPLETED'
        },
        select: { storagePath: true }
      });
      const completedPaths = new Set(existingDocs.map(d => d.storagePath));

      const filesToProcess = pdfFiles.filter(f => {
        const fullGsPath = `gs://${bucket.name}/${f.name}`;
        return !completedPaths.has(fullGsPath);
      });

      console.log(`[BatchIngest] ${completedPaths.size} files already completed. ${filesToProcess.length} remaining to process.`);

      if (filesToProcess.length === 0) {
        console.log(`[BatchIngest] Folder ${folderPrefix} is already fully ingested.`);
        continue;
      }

      // Process in batches
      for (let i = 0; i < filesToProcess.length; i += batchSize) {
        const batch = filesToProcess.slice(i, i + batchSize);
        console.log(`\n--- Processing Batch ${Math.floor(i / batchSize) + 1} of ${Math.ceil(filesToProcess.length / batchSize)} for ${folderPrefix} ---`);
        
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
          // Pass the dynamic collection name to the ingestion service
          await ingestionService.processDocument(job.id, doc.id, fullGsPath, collectionName);
          console.log(`[BatchIngest] Finished ingestion for: ${file.name}`);
        });

        // Wait for the entire batch to finish before moving to the next
        // Use allSettled so if one file fails, the whole batch doesn't crash
        const results = await Promise.allSettled(batchPromises);
        const failedCount = results.filter(r => r.status === 'rejected').length;
        if (failedCount > 0) {
          console.warn(`[BatchIngest] WARNING: ${failedCount} files failed in this batch.`);
        }
        
        console.log(`--- Batch ${Math.floor(i / batchSize) + 1} for ${folderPrefix} completed! ---\n`);
      }
      
      console.log(`[BatchIngest] Completed processing all files for folder ${folderPrefix}.\n`);
    }

    console.log("[BatchIngest] All 5 folders have been processed successfully!");
  } catch (error) {
    console.error("[BatchIngest] Fatal error during multi-folder batch ingestion:", error);
  } finally {
    await prisma.$disconnect();
  }
}

runMultiFolderBatch();
