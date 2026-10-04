import express from "express";
import multer from "multer";
import { 
  handleRagQuery, 
  handleDocumentUpload, 
  getRagHealth,
  getRagSources,
  getRagStats
} from "../controllers/ragController";

import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth } from "../middleware/rbac";

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024, // 50 MB
  },
});

// ── Hybrid RAG Query ────────────────────────────────────────────────────────
router.post("/rag/query", authMiddleware, requireAuth, handleRagQuery);

// ── Document Upload & Ingestion ─────────────────────────────────────────────
router.post("/rag/upload", authMiddleware, requireAuth, upload.single("file"), handleDocumentUpload);

// ── Health Check ────────────────────────────────────────────────────────────
router.get("/rag/health", getRagHealth);

// ── Sources ─────────────────────────────────────────────────────────────────
router.get("/rag/sources", getRagSources);

// ── Stats ───────────────────────────────────────────────────────────────────
router.get("/rag/stats", getRagStats);

export default router;
