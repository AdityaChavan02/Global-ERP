require('dotenv').config();
import { PrismaClient } from '@prisma/client';
import { firebaseDocumentService } from './firebase-document.service';
import { pdfParserService } from './pdf-parser.service';
import { chunkingService } from './chunking.service';
import { embeddingService } from './embedding.service';
import { qdrantService } from './qdrant.service';
import { imageProcessingService } from './image-processing.service';
import { v2 as cloudinary } from 'cloudinary';

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

const prisma = new PrismaClient();

export class IngestionService {
  async processDocument(jobId: string, documentId: string, storagePath: string, collectionName: string) {
    try {
      await this.updateJobStatus(jobId, 'IN_PROGRESS', 5);

      // 1. Download PDF
      const localPdfPath = await firebaseDocumentService.downloadDocument(storagePath);
      await this.updateJobStatus(jobId, 'IN_PROGRESS', 20);

      // 2. Parse PDF (Text, Images, Tables)
      const extractionResult = await pdfParserService.parsePDF(localPdfPath);
      await this.updateJobStatus(jobId, 'IN_PROGRESS', 40);

      // Update Document total pages
      await prisma.document.update({
        where: { id: documentId },
        data: { totalPages: extractionResult.pages.length }
      });

      // 3. Process Images using Vision Model & Upload to Cloudinary
      const imageDescriptions = new Map<string, string>();
      const imageUrls = new Map<string, string>();
      
      for (let i = 0; i < extractionResult.images.length; i++) {
        const img = extractionResult.images[i];
        
        // Generate description
        const desc = await imageProcessingService.generateDescription(img.imagePath);
        imageDescriptions.set(img.imagePath, desc);
        
        // Upload to Cloudinary
        try {
          const uploadRes = await cloudinary.uploader.upload(img.imagePath, {
            folder: "rag_images/is_code",
          });
          imageUrls.set(img.imagePath, uploadRes.secure_url);
        } catch (err: any) {
          console.warn(`[IngestionService] Failed to upload image to Cloudinary: ${JSON.stringify(err) || err}`);
        }

        // update progress gradually
        const progress = 40 + Math.floor((i / extractionResult.images.length) * 20);
        await this.updateJobStatus(jobId, 'IN_PROGRESS', progress);
      }

      // 4. Chunking & Metadata Attachment
      const chunks = await chunkingService.createChunks(
        extractionResult.pages,
        extractionResult.tables,
        extractionResult.images,
        imageDescriptions,
        imageUrls
      );
      await this.updateJobStatus(jobId, 'IN_PROGRESS', 70);

      // Save chunks to DB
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

      // 6. Store in Qdrant
      // Assume vector dimension based on the first vector
      if (vectors.length > 0) {
        await qdrantService.ensureCollection(collectionName, vectors[0].length);
        await qdrantService.upsertChunks(collectionName, chunks, vectors);
      }
      
      // Update Document total chunks
      await prisma.document.update({
        where: { id: documentId },
        data: { totalChunks: chunks.length, status: 'COMPLETED' }
      });

      await this.updateJobStatus(jobId, 'COMPLETED', 100);

    } catch (error) {
      console.error(`[IngestionService] Job ${jobId} failed:`, error);
      await this.updateJobStatus(jobId, 'FAILED', 0);
      await prisma.document.update({
        where: { id: documentId },
        data: { status: 'FAILED' }
      });
    }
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
