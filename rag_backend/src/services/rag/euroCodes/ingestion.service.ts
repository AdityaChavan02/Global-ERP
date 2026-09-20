require('dotenv').config();
import { PrismaClient } from '@prisma/client';
import { r2DocumentService } from './r2-document.service';
import { pdfParserService } from './pdf-parser.service';
import { chunkingService } from './chunking.service';
import { embeddingService } from './embedding.service';
import { upsertTrackChunks } from '../shared/pgVectorStore.service';
import { imageProcessingService } from './image-processing.service';
import { ocrFilteringService } from '../shared/ocr-filtering.service';
import { uploadImageToStorage as uploadImageToR2 } from '../shared/r2-storage.service';
import * as path from 'path';

const prisma = new PrismaClient();
// Self-hosted pgvector table for this track (replaces the Qdrant collection).
// qdrant.service.ts is left in place, untouched and unused, for reference.
const TRACK_TABLE = 'rag_vectors_euro_codes';

export class IngestionService {

  /**
   * Processes a SINGLE PDF/DOC/DOCX/XLS/XLSX document through the Euro Codes pipeline:
   * Download → Parse (text/images/tables) → OCR Filter (Text-images → OCR Text, Pure-images → R2 + Vision AI) → Chunk → Embed → Qdrant + PostgreSQL
   */
  async processDocument(jobId: string, documentId: string, storagePath: string, collectionName: string) {
    try {
      await this.updateJobStatus(jobId, 'IN_PROGRESS', 5);

      // 1. Download Document from R2 Storage
      const localPdfPath = await r2DocumentService.downloadDocument(storagePath);
      await this.updateJobStatus(jobId, 'IN_PROGRESS', 20);

      // 2. Parse Document (Text, Images, Tables)
      const extractionResult = await pdfParserService.parsePDF(localPdfPath);
      await this.updateJobStatus(jobId, 'IN_PROGRESS', 40);

      // Update Document total pages
      await prisma.document.update({
        where: { id: documentId },
        data: { totalPages: extractionResult.pages.length }
      });

      // 3. Process Images: OCR Filter for Scanned Text vs Pure Technical Diagrams
      const imageDescriptions = new Map<string, string>();
      const imageUrls = new Map<string, string>();
      const pureImages: any[] = [];
      
      for (let i = 0; i < extractionResult.images.length; i++) {
        const img = extractionResult.images[i];
        
        // Perform OCR classification check
        const classification = await ocrFilteringService.classifyAndExtract(img.imagePath);

        if (!classification.isPureImage && classification.ocrText) {
          // Scanned text image: Append OCR text directly to page text! Do NOT upload to R2
          console.log(`[EuroCodesIngestionService] 📝 OCR extracted text block (${classification.wordCount} words) from ${path.basename(img.imagePath)}. Appending to text chunks instead of R2.`);
          const pageObj = extractionResult.pages.find(p => p.pageNumber === img.pageNumber);
          if (pageObj) {
            pageObj.text += `\n\n[OCR Text Content]:\n${classification.ocrText}`;
          }
          continue;
        }

        // Pure technical diagram / drawing: Keep as visual image for Cloudflare R2
        pureImages.push(img);

        // Generate AI description for pure technical image
        const desc = await imageProcessingService.generateDescription(img.imagePath);
        imageDescriptions.set(img.imagePath, desc);
        
        // Upload to Cloudflare R2
        try {
          const r2Url = await uploadImageToR2(img.imagePath, 'rag_images/euro_codes');
          imageUrls.set(img.imagePath, r2Url);
          console.log(`[R2Storage] Uploaded pure technical diagram: ${path.basename(img.imagePath)} → ${r2Url}`);
        } catch (err: any) {
          console.warn(`[EuroCodesIngestionService] Failed to upload image to R2: ${JSON.stringify(err) || err}`);
        }

        const progress = 40 + Math.floor((i / extractionResult.images.length) * 20);
        await this.updateJobStatus(jobId, 'IN_PROGRESS', progress);
      }

      // 4. Chunking & Metadata Attachment (Chapter/Section/Subsection hierarchy)
      const chunks = await chunkingService.createChunks(
        extractionResult.pages,
        extractionResult.tables,
        pureImages,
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
      console.error(`[EuroCodesIngestionService] Job ${jobId} failed:`, error);
      await this.updateJobStatus(jobId, 'FAILED', 0);
      await prisma.document.update({
        where: { id: documentId },
        data: { status: 'FAILED' }
      });
    }
  }

  /**
   * Recursively finds ALL PDF/DOC/DOCX/XLS/XLSX files under a R2 Storage folder path (at any depth)
   * and processes each one through the full Euro Codes pipeline.
   *
   * @param folderPath R2 Storage folder path e.g. 'Euro Codes/'
   * @param collectionName Qdrant collection to write vectors into
   */
  async processFolder(folderPath: string, collectionName: string): Promise<{ total: number; succeeded: number; failed: number }> {
    console.log(`[EuroCodesIngestionService] Starting folder ingestion: ${folderPath} → collection: ${collectionName}`);

    // 1. Recursively list ALL files under the folder at any depth
    const docPaths = await r2DocumentService.listFilesInFolder(folderPath);

    if (docPaths.length === 0) {
      console.warn(`[EuroCodesIngestionService] No document files found under: ${folderPath}`);
      return { total: 0, succeeded: 0, failed: 0 };
    }

    console.log(`[EuroCodesIngestionService] Found ${docPaths.length} document(s). Processing sequentially...`);

    let succeeded = 0;
    let failed = 0;

    // 2. Process each document one by one through the full Euro Codes pipeline
    for (let i = 0; i < docPaths.length; i++) {
      const docPath = docPaths[i];
      const docName = docPath.split('/').pop() || docPath;

      console.log(`[EuroCodesIngestionService] [${i + 1}/${docPaths.length}] Processing: ${docPath}`);

      try {
        // Find or create the Document record
        let doc = await prisma.document.findFirst({ where: { storagePath: docPath } });

        if (doc && doc.status === 'COMPLETED') {
          console.log(`[EuroCodesIngestionService] ⏩ [${i + 1}/${docPaths.length}] Already completed, skipping: ${docName}`);
          succeeded++;
          continue;
        }

        if (!doc) {
          doc = await prisma.document.create({
            data: { name: docName, storagePath: docPath, status: 'PENDING' }
          });
        } else {
          // Clean up previous chunks if re-ingesting this document
          await prisma.documentChunk.deleteMany({ where: { documentId: doc.id } });
          await prisma.document.update({
            where: { id: doc.id },
            data: { status: 'PENDING', totalChunks: 0, totalPages: 0 }
          });
        }

        // Create an individual ingestion job record for this document
        const job = await prisma.ingestionJob.create({
          data: { documentId: doc.id, status: 'STARTED', progress: 0 }
        });

        // Run the full Euro Codes pipeline on this single document
        await this.processDocument(job.id, doc.id, docPath, collectionName);
        succeeded++;

        console.log(`[EuroCodesIngestionService] ✓ Completed: ${docName}`);
      } catch (err) {
        failed++;
        console.error(`[EuroCodesIngestionService] ✗ Failed: ${docName}`, err);
      }
    }

    console.log(`[EuroCodesIngestionService] Folder ingestion complete | Total: ${docPaths.length} | Succeeded: ${succeeded} | Failed: ${failed}`);
    return { total: docPaths.length, succeeded, failed };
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
