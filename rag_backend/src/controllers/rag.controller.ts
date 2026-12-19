import { protect } from "../prisma/fieldCrypto";
import { Request, Response } from 'express';
import { runIngestionWorker } from '../workers/document-ingestion.worker';
import { PrismaClient } from '@prisma/client';

const prisma = protect(new PrismaClient());

export class RAGController {
  async ingestDocument(req: Request, res: Response) {
    try {
      const { documentPath } = req.body;
      
      if (!documentPath) {
        return res.status(400).json({ error: 'documentPath is required in the body' });
      }

      const jobId = await runIngestionWorker(documentPath);
      
      return res.status(202).json({
        message: 'Ingestion job started',
        jobId,
        documentPath
      });
    } catch (error: any) {
      console.error('[RAGController] Error starting ingestion:', error);
      return res.status(500).json({ error: error.message || 'Internal Server Error' });
    }
  }

  async getJobStatus(req: Request, res: Response) {
    try {
      const { jobId } = req.params;
      const job = await prisma.ingestionJob.findUnique({
        where: { id: jobId as string }
      });

      if (!job) {
        return res.status(404).json({ error: 'We couldn\'t find job. It may have been moved or removed.' });
      }

      return res.json(job);
    } catch (error: any) {
      return res.status(500).json({ error: error.message || 'Internal Server Error' });
    }
  }
}

export const ragController = new RAGController();
