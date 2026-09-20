import { ingestionService } from '../services/rag/isCode/ingestion.service';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function runIngestionWorker(documentPath: string) {
  try {
    // Check if document exists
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
    } else {
      // Clean up previous chunks and jobs if re-running
      await prisma.documentChunk.deleteMany({ where: { documentId: doc.id } });
      await prisma.document.update({
        where: { id: doc.id },
        data: { status: 'PENDING', totalChunks: 0, totalPages: 0 }
      });
    }

    const job = await prisma.ingestionJob.create({
      data: {
        documentId: doc.id,
        status: 'STARTED',
        progress: 0
      }
    });

    // Run ingestion asynchronously in the background
    setImmediate(() => {
      ingestionService.processDocument(job.id, doc!.id, documentPath, process.env.QDRANT_COLLECTION || 'vault_rag_openrouter')
        .catch(err => console.error('[Worker] Fatal error:', err));
    });

    return job.id;
  } catch (error) {
    console.error('[Worker] Failed to start ingestion worker:', error);
    throw error;
  }
}

