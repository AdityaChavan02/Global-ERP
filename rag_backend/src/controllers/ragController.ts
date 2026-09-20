import { Request, Response } from "express";
import { orchestrateHybridQuery } from "../services/rag/databaseService/queryOrchestratorService";
import { ingestDocument } from "../services/rag/databaseService/documentIngestionService";
import { listSources } from "../services/rag/databaseService/vectorRetrievalService";
import { countGeneralAll } from "../services/rag/databaseService/pgVectorGeneralService";
import { QdrantClient } from "@qdrant/js-client-rest";

// Left in place, unused, for reference - stats now come from Postgres/pgvector
// (see pgVectorGeneralService.ts) instead of Qdrant.
const qdrantUrl = process.env.QDRANT_URL || "http://localhost:6333";
const qdrantCollection = process.env.QDRANT_COLLECTION || "rag_documents_v3";
const qdrantApiKey = process.env.QDRANT_API_KEY || "";
const qdrant = new QdrantClient({ url: qdrantUrl, apiKey: qdrantApiKey });

// ────────────────────────────────────────────────────────────────────────────
// POST /api/rag/query
// ────────────────────────────────────────────────────────────────────────────

export const handleRagQuery = async (req: Request, res: Response) => {
  try {
    const { query, department_id, user_id, top_k, chat_history, collection_name } = req.body;

    if (!query || typeof query !== "string" || query.trim().length === 0) {
      res.status(400).json({
        error: "A non-empty 'query' string is required.",
      });
      return;
    }

    if (query.trim().length > 2000) {
      res.status(400).json({
        error: "Query exceeds the maximum length of 2000 characters.",
      });
      return;
    }

    const reqUser = (req as any).user;
    const authDepartmentId = reqUser?.department_id;
    const finalDepartmentId = authDepartmentId || (typeof department_id === "string" ? department_id : undefined);

    const result = await orchestrateHybridQuery({
      query: query.trim(),
      departmentId: finalDepartmentId,
      userId: typeof user_id === "number" ? user_id : undefined,
      topK: typeof top_k === "number" && top_k > 0 ? Math.min(top_k, 20) : 5,
      chatHistory: Array.isArray(chat_history) ? chat_history : undefined,
      collectionName: typeof collection_name === "string" ? collection_name : undefined,
    });

    if (result.answerStream) {
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        "Connection": "keep-alive",
      });

      // Send metadata immediately
      res.write(`data: ${JSON.stringify({
        type: "metadata",
        data: {
          intent: result.intent,
          reasoning: result.reasoning,
          pipeline: result.pipeline,
        }
      })}\n\n`);

      // Stream the chunks
      try {
        for await (const chunk of result.answerStream) {
          res.write(`data: ${JSON.stringify(chunk)}\n\n`);
        }
      } catch (err) {
        console.error("[RAG Controller] Stream interrupted:", err);
      }
      res.end();
    } else {
      // Fallback for non-streaming paths (e.g. data import)
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        "Connection": "keep-alive",
      });
      res.write(`data: ${JSON.stringify({
        type: "metadata",
        data: {
          intent: result.intent,
          reasoning: result.reasoning,
          pipeline: result.pipeline,
          confidence: result.confidence,
          sources: result.sources
        }
      })}\n\n`);
      res.write(`data: ${JSON.stringify({ type: "chunk", text: result.answer })}\n\n`);
      res.end();
    }
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("[RAG Controller] Query error:", msg);
    res.status(500).json({
      success: false,
      error: "An internal error occurred while processing your query.",
      detail: process.env.NODE_ENV === "development" ? msg : undefined,
    });
  }
};

// ────────────────────────────────────────────────────────────────────────────
// POST /api/rag/upload
// ────────────────────────────────────────────────────────────────────────────

export const handleDocumentUpload = async (req: Request, res: Response) => {
  try {
    const file = (req as Request & { file?: Express.Multer.File }).file;

    if (!file) {
      res.status(400).json({ error: "No file was uploaded." });
      return;
    }

    const allowedMimeTypes = [
      "application/pdf",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/vnd.ms-excel",
      "text/plain",
      "text/csv",
    ];

    if (!allowedMimeTypes.includes(file.mimetype)) {
      res.status(415).json({
        error: `Unsupported file type: ${file.mimetype}. Allowed types: PDF, DOCX, DOC, XLSX, XLS, TXT, CSV.`,
      });
      return;
    }

    const reqUser = (req as any).user;
    const authDepartmentId = reqUser?.department_id;
    const departmentId = authDepartmentId || (typeof req.body.department_id === "string" ? req.body.department_id : undefined);

    const result = await ingestDocument(
      file.buffer,
      file.originalname,
      file.mimetype,
      departmentId
    );

    if (!result.success) {
      res.status(502).json({
        success: false,
        error: result.message,
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: {
        document_id: result.documentId,
        chunk_count: result.chunkCount,
        filename: file.originalname,
        message: result.message,
      },
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("[RAG Controller] Upload error:", msg);
    res.status(500).json({
      success: false,
      error: "An internal error occurred during document upload.",
      detail: process.env.NODE_ENV === "development" ? msg : undefined,
    });
  }
};

// ────────────────────────────────────────────────────────────────────────────
// GET /api/rag/health
// ────────────────────────────────────────────────────────────────────────────

export const getRagHealth = async (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    service: "Native TS Hybrid RAG",
    timestamp: new Date().toISOString(),
  });
};

// ────────────────────────────────────────────────────────────────────────────
// GET /api/rag/sources
// ────────────────────────────────────────────────────────────────────────────

export const getRagSources = async (_req: Request, res: Response) => {
  try {
    const sources = await listSources();
    res.status(200).json({
      success: true,
      data: sources
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    res.status(500).json({
      success: false,
      error: "Failed to fetch sources.",
      detail: process.env.NODE_ENV === "development" ? msg : undefined,
    });
  }
};

// ────────────────────────────────────────────────────────────────────────────
// GET /api/rag/stats
// ────────────────────────────────────────────────────────────────────────────

export const getRagStats = async (_req: Request, res: Response) => {
  try {
    const pointsCount = await countGeneralAll();
    res.status(200).json({
      success: true,
      data: {
        points_count: pointsCount,
        status: "green",
        vectors_count: pointsCount,
        segments_count: 0
      }
    });
  } catch (error: unknown) {
    res.status(200).json({
      success: true,
      data: {
        points_count: 0,
        status: "not_created",
        vectors_count: 0,
        segments_count: 0
      }
    });
  }
};
