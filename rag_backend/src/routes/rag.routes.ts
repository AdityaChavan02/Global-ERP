import { Router } from 'express';
import { ragController } from '../controllers/rag.controller';

const router = Router();

router.post('/ingest', (req, res) => ragController.ingestDocument(req, res));
router.get('/job/:jobId', (req, res) => ragController.getJobStatus(req, res));

export default router;
