import { Router } from 'express';
import { ragController } from '../controllers/rag.controller';
import { folderIngestionController } from '../controllers/folderIngestionController';

const router = Router();

// ── Single document ingestion (Track 2 / IS-Code) ───────────────────────────
router.post('/ingest', (req, res) => ragController.ingestDocument(req, res));
router.get('/job/:jobId', (req, res) => ragController.getJobStatus(req, res));

// ── Folder ingestion (Track 2, SP-7, ACI, BS Codes, Euro Codes) ─────────────
// POST /api/rag/ingest-folder
// Body: { "folderPath": "sp7_docs/Part_A", "track": "sp7" }
// Recursively finds all PDFs under folderPath (at any sub-folder depth)
// and processes each through the full Track 2-identical pipeline.
// Valid tracks: is_code | sp7 | aci | bs_codes | euro_codes
router.post('/ingest-folder', (req, res) => folderIngestionController.ingestFolder(req, res));

export default router;
