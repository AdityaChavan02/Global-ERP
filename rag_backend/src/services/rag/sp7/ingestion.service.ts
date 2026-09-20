require('dotenv').config();
import { PrismaClient } from '@prisma/client';
import { r2DocumentService } from './r2-document.service';
import { pdfParserService } from './pdf-parser.service';
import { chunkingService } from './chunking.service';
import { embeddingService } from './embedding.service';
import { upsertTrackChunks } from '../shared/pgVectorStore.service';
import { imageProcessingService } from './image-processing.service';
import { uploadImageToStorage as uploadImageToR2 } from '../shared/r2-storage.service';

const prisma = new PrismaClient();
// Self-hosted pgvector table for this track (replaces the Qdrant collection).
// qdrant.service.ts is left in place, untouched and unused, for reference.
const TRACK_TABLE = 'rag_vectors_sp7';

export class IngestionService {

  /**
   * Processes a SINGLE PDF document through the full Track 2 pipeline:
   * Download → Parse (text/images/tables) → Vision AI descriptions → Chunk → Embed → Qdrant + PostgreSQL
   */
  async processDocument(jobId: string, documentId: string, storagePath: string, collectionName: string) {
    try {
      await this.updateJobStatus(jobId, 'IN_PROGRESS', 5);

      // 1. Download PDF from R2 Storage
      const localPdfPath = await r2DocumentService.downloadDocument(storagePath);
      await this.updateJobStatus(jobId, 'IN_PROGRESS', 20);

      // 2. Parse PDF (Text, Images, Tables)
      const extractionResult = await pdfParserService.parsePDF(localPdfPath);
      await this.updateJobStatus(jobId, 'IN_PROGRESS', 40);

      // Update Document total pages
      await prisma.document.update({
        where: { id: documentId },
        data: { totalPages: extractionResult.pages.length }
      });

      // 3. Process Images using Vision Model & Upload to R2
      const imageDescriptions = new Map<string, string>();
      const imageUrls = new Map<string, string>();
      
      for (let i = 0; i < extractionResult.images.length; i++) {
        const img = extractionResult.images[i];
        
        // Generate AI description for the image
        const desc = await imageProcessingService.generateDescription(img.imagePath);
        imageDescriptions.set(img.imagePath, desc);
        
        // Upload to Cloudflare R2
        try {
          const r2Url = await uploadImageToR2(img.imagePath, 'rag_images/sp7');
          imageUrls.set(img.imagePath, r2Url);
        } catch (err: any) {
          console.warn(`[SP7IngestionService] Failed to upload image to R2: ${JSON.stringify(err) || err}`);
        }

        const progress = 40 + Math.floor((i / extractionResult.images.length) * 20);
        await this.updateJobStatus(jobId, 'IN_PROGRESS', progress);
      }

      // 4. Chunking & Metadata Attachment (Chapter/Section/Subsection hierarchy)
      const chunks = await chunkingService.createChunks(
        extractionResult.pages,
        extractionResult.tables,
        extractionResult.images,
        imageDescriptions,
        imageUrls
      );
      await this.updateJobStatus(jobId, 'IN_PROGRESS', 70);

      // Save chunks to PostgreSQL
      await prisma.$transaction(
        chunks.map(chunk => prisma.documentChunk.create({
          data: {
            documentId: documentId,
            chunkId: chunk.chunkId,
            pageNumber: chunk.pageNumber,
            chapter: chunk.chapter,
            section: chunk.section,
            subsection: chunk.subsection,
            contentType: chunk.contentType
          }
        }))
      );

      // 5. Generate Embeddings
      const textsToEmbed = chunks.map(c => c.text);
      const vectors = await embeddingService.embedTexts(textsToEmbed);
      await this.updateJobStatus(jobId, 'IN_PROGRESS', 85);

      // 6. Store Vectors in Postgres/pgvector (was: Qdrant)
      if (vectors.length > 0) {
        await upsertTrackChunks(prisma, TRACK_TABLE, chunks, vectors);
      }
      
      // Update Document record with final chunk count
      await prisma.document.update({
        where: { id: documentId },
        data: { totalChunks: chunks.length, status: 'COMPLETED' }
      });

      await this.updateJobStatus(jobId, 'COMPLETED', 100);

    } catch (error) {
      console.error(`[SP7IngestionService] Job ${jobId} failed:`, error);
      await this.updateJobStatus(jobId, 'FAILED', 0);
      await prisma.document.update({
        where: { id: documentId },
        data: { status: 'FAILED' }
      });
    }
  }

  /**
   * Recursively finds ALL PDF files under a R2 Storage folder path (at any depth)
   * and processes each one through the full Track 2 pipeline.
   *
   * Folder structure example:
   *   is_code_docs/
   *   ├── Part_A/Chapter1.pdf          ← found
   *   ├── Part_A/Sub/Annex.pdf         ← found
   *   └── Overview.pdf                 ← found
   *
   * @param folderPath R2 Storage folder path e.g. 'is_code_docs/' or 'is_code_docs/Part_A'
   * @param collectionName Qdrant collection to write vectors into
   */
  async processFolder(folderPath: string, collectionName: string): Promise<{ total: number; succeeded: number; failed: number }> {
    console.log(`[SP7IngestionService] Starting folder ingestion: ${folderPath} → collection: ${collectionName}`);

    // 1. Recursively list ALL PDF files under the folder at any depth
    const pdfPaths = await r2DocumentService.listFilesInFolder(folderPath);

    if (pdfPaths.length === 0) {
      console.warn(`[SP7IngestionService] No PDF files found under: ${folderPath}`);
      return { total: 0, succeeded: 0, failed: 0 };
    }

    console.log(`[SP7IngestionService] Found ${pdfPaths.length} PDF(s). Processing sequentially...`);

    let succeeded = 0;
    let failed = 0;

    // 2. Process each PDF one by one through the full Track 2 pipeline
    for (let i = 0; i < pdfPaths.length; i++) {
      const pdfPath = pdfPaths[i];
      const docName = pdfPath.split('/').pop() || pdfPath;

      console.log(`[SP7IngestionService] [${i + 1}/${pdfPaths.length}] Processing: ${pdfPath}`);

      try {
        // Find or create the Document record
        let doc = await prisma.document.findFirst({ where: { storagePath: pdfPath } });

        if (doc && doc.status === 'COMPLETED') {
          console.log(`[SP7IngestionService] ⏩ [${i + 1}/${pdfPaths.length}] Already completed, skipping: ${docName}`);
          succeeded++;
          continue;
        }

        if (!doc) {
          doc = await prisma.document.create({
            data: { name: docName, storagePath: pdfPath, status: 'PENDING' }
          });
        } else {
          // Clean up previous chunks if re-ingesting this PDF
          await prisma.documentChunk.deleteMany({ where: { documentId: doc.id } });
          await prisma.document.update({
            where: { id: doc.id },
            data: { status: 'PENDING', totalChunks: 0, totalPages: 0 }
          });
        }

        // Create an individual ingestion job record for this PDF
        const job = await prisma.ingestionJob.create({
          data: { documentId: doc.id, status: 'STARTED', progress: 0 }
        });

        // Run the full Track 2 pipeline on this single PDF
        await this.processDocument(job.id, doc.id, pdfPath, collectionName);
        succeeded++;

        console.log(`[SP7IngestionService] ✓ Completed: ${docName}`);
      } catch (err) {
        failed++;
        console.error(`[SP7IngestionService] ✗ Failed: ${docName}`, err);
      }
    }

    console.log(`[SP7IngestionService] Folder ingestion complete | Total: ${pdfPaths.length} | Succeeded: ${succeeded} | Failed: ${failed}`);
    return { total: pdfPaths.length, succeeded, failed };
  }

  private async updateJobStatus(jobId: string, status: string, progress: number) {
    await prisma.ingestionJob.update({
      where: { id: jobId },
      data: {
        status,
        progress,
        ...(status === 'COMPLETED' || status === 'FAILED' ? { completedAt: new Date() } : {})
      }
    });
  }
}

export const ingestionService = new IngestionService();
