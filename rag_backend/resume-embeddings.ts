import { PrismaClient } from '@prisma/client';
import { embeddingService } from './src/services/rag/isCode/embedding.service';
import { qdrantService } from './src/services/rag/isCode/qdrant.service';

const prisma = new PrismaClient();

async function embedExistingChunks(documentPath: string) {
  try {
    const doc = await prisma.document.findFirst({
      where: { storagePath: documentPath }
    });

    if (!doc) {
      console.error("Document not found!");
      return;
    }

    const documentId = doc.id;
    
    console.log('[Resume Embeddings] Fetching chunks from DB...');
    const chunksFromDb = await prisma.documentChunk.findMany({
      where: { documentId }
    });

    if (chunksFromDb.length === 0) {
      console.error("No chunks found in the DB. Please run the full resume-trigger.ts.");
      return;
    }

    console.log(`[Resume Embeddings] Found ${chunksFromDb.length} chunks. Generating Embeddings...`);
    const textsToEmbed = chunksFromDb.map(c => c.text);
    const vectors = await embeddingService.embedTexts(textsToEmbed);

    console.log('[Resume Embeddings] Upserting vectors and metadata into Qdrant...');
    if (vectors.length > 0) {
      await qdrantService.ensureCollection("is_code", vectors[0].length);
      await qdrantService.upsertChunks("is_code", chunksFromDb as any, vectors);
    }
    
    await prisma.document.update({
      where: { id: documentId },
      data: { totalChunks: chunksFromDb.length, status: 'COMPLETED' }
    });

    console.log('[Resume Embeddings] Completely Finished! Pipeline executed successfully.');
  } catch (err) {
    console.error('[Resume Embeddings] Pipeline Failed:', err);
  }
}

embedExistingChunks("gs://example-bucket.invalid/design/IS-CODE-2026.pdf");


