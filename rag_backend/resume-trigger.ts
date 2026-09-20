import { PrismaClient } from '@prisma/client';
import { pdfParserService } from './src/services/rag/isCode/pdf-parser.service';
import { chunkingService } from './src/services/rag/isCode/chunking.service';
import { embeddingService } from './src/services/rag/isCode/embedding.service';
import { qdrantService } from './src/services/rag/isCode/qdrant.service';
import { imageProcessingService } from './src/services/rag/isCode/image-processing.service';

const prisma = new PrismaClient();

async function resumeIngestion(localPdfPath: string, documentPath: string) {
  try {
    let doc = await prisma.document.findFirst({
      where: { storagePath: documentPath }
    });

    if (!doc) {
      doc = await prisma.document.create({
        data: {
          name: documentPath.split('/').pop() || 'Unknown Document',
          storagePath: documentPath,
          status: 'PENDING'
        }
      });
    }
    const documentId = doc.id;

    // Clean up previous chunks if any
    await prisma.documentChunk.deleteMany({ where: { documentId } });

    console.log('[Resume] 1/5 Parsing PDF (Extracting text, tables, images)...');
    const extractionResult = await pdfParserService.parsePDF(localPdfPath);

    await prisma.document.update({
      where: { id: documentId },
      data: { totalPages: extractionResult.pages.length }
    });

    console.log(`[Resume] 2/5 Processing ${extractionResult.images.length} images via OpenRouter Vision...`);
    const imageDescriptions = new Map<string, string>();
    for (let i = 0; i < extractionResult.images.length; i++) {
      const img = extractionResult.images[i];
      const desc = await imageProcessingService.generateDescription(img.imagePath);
      imageDescriptions.set(img.imagePath, desc);
    }

    console.log('[Resume] 3/5 Chunking document...');
    const chunks = await chunkingService.createChunks(
      extractionResult.pages,
      extractionResult.tables,
      extractionResult.images,
      imageDescriptions
    );

    console.log(`[Resume] Saving ${chunks.length} chunks to PostgreSQL DB...`);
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

    console.log(`[Resume] 4/5 Generating Embeddings for ${chunks.length} chunks...`);
    const textsToEmbed = chunks.map(c => c.text);
    const vectors = await embeddingService.embedTexts(textsToEmbed);

    console.log('[Resume] 5/5 Upserting vectors and metadata into Qdrant...');
    if (vectors.length > 0) {
      await qdrantService.ensureCollection("is_code", vectors[0].length);
      await qdrantService.upsertChunks("is_code", chunks, vectors);
    }
    
    await prisma.document.update({
      where: { id: documentId },
      data: { totalChunks: chunks.length, status: 'COMPLETED' }
    });

    console.log('[Resume] Completely Finished! Pipeline executed successfully.');
  } catch (err) {
    console.error('[Resume] Pipeline Failed:', err);
  }
}

resumeIngestion(
  "C:\\Users\\KIIT0001\\AppData\\Local\\Temp\\rag-ingest-n4DfrB\\IS-CODE-2026.pdf",
  "gs://example-bucket.invalid/design/IS-CODE-2026.pdf"
);


