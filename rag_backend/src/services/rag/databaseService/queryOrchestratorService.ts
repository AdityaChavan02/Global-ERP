import { analyzeQuery, QueryIntent } from "./queryAnalyzer";
import { generateSQLQuery } from "./databaseQueryGenerator";
import { validateAndSanitizeSQL, executeSQL } from "./sqlValidatorService";
import { retrieveVectorContext, VectorChunk } from "./vectorRetrievalService";
import { mergeContext, DatabaseContext } from "./contextMergerService";
import { generateAnswerStream, StreamChunk } from "./answerGenerationService";
import { processDataImport } from "./dataImportService";

export interface OrchestratorInput {
  query: string;
  departmentId?: string;
  userId?: number;
  topK?: number;
  chatHistory?: any[];
  collectionName?: string;
}

const COLLECTION_MAP: Record<string, { collection: string; sourceLabel: string; documentId: string }> = {
  "ACI":           { collection: "aci",           sourceLabel: "ACI Code",     documentId: "ACI-CODE" },
  "BS Codes_Str":  { collection: "bs_codes_str",  sourceLabel: "BS Code",      documentId: "BS-CODE" },
  "Euro Codes":    { collection: "euro_codes",     sourceLabel: "Euro Code",    documentId: "EURO-CODE" },
  "IS CODE 2":     { collection: "is_code",        sourceLabel: "IS-CODE-2026", documentId: "IS-CODE-2026" },
  "sp-7":          { collection: "sp_7",           sourceLabel: "SP-7",         documentId: "SP-7" },
  "sp7":           { collection: "sp_7",           sourceLabel: "SP-7",         documentId: "SP-7" },
};

export interface OrchestratorResult {
  answerStream?: AsyncGenerator<StreamChunk, void, unknown>;
  answer?: string; // fallback for non-streaming paths
  confidence: "HIGH" | "MEDIUM" | "LOW" | "NOT_FOUND";
  sources: string[];
  intent: QueryIntent;
  reasoning: string;
  pipeline: {
    database: {
      ran: boolean;
      sql?: string;
      rowCount?: number;
      error?: string;
      rows?: any[];
      explanation?: string;
    };
    vector: {
      ran: boolean;
      chunkCount?: number;
      error?: string;
    };
    import?: {
      ran: boolean;
      rowsAffected?: number;
      targetTable?: string;
      error?: string;
    };
  };
}

/**
 * Master pipeline orchestrator for the Hybrid RAG system.
 */
export async function orchestrateHybridQuery(
  input: OrchestratorInput
): Promise<OrchestratorResult> {
  const { query, departmentId, chatHistory = [], collectionName } = input;

  if (!query || query.trim().length === 0) {
    throw new Error("A non-empty query is required.");
  }

  // ── Step 1: Intent Analysis ───────────────────────────────────
  let intent: QueryIntent = "DOCUMENT";
  let reasoning = "Defaulting to DOCUMENT intent as the primary path.";
  
  try {
    const analysis = await analyzeQuery(query.trim(), departmentId);
    intent = analysis.intent;
    reasoning = analysis.reasoning;
    console.log(`[Orchestrator] Intent: ${intent} | Reasoning: ${reasoning}`);
  } catch (err) {
    console.warn("[Orchestrator] Intent analysis failed, falling back to DOCUMENT intent:", err);
  }

  // ── Step 1.5: Data Import ─────────────────────────────────────
  if (intent === "DATA_IMPORT") {
    return {
      answer: "File upload and data import from chat is currently disabled.",
      confidence: "HIGH",
      sources: [],
      intent,
      reasoning,
      pipeline: {
        database: { ran: false },
        vector: { ran: false },
        import: { ran: false, error: "Data import from chat is disabled." }
      }
    };
  }

  // ALWAYS check both PostgreSQL AND vector DB for every query.
  const runDB = true;
  const runVector = true;
  console.log(`[Orchestrator] Intent=${intent} | runDB=${runDB} | runVector=${runVector} | Collection=${collectionName || 'auto'}`);

  // Determine target collection config based on explicit tab click or query keywords
  const lowerQuery = query.toLowerCase();
  let targetCollectionConfig = COLLECTION_MAP[collectionName || ''];

  if (!targetCollectionConfig) {
    if (lowerQuery.includes("sp-7") || lowerQuery.includes("sp7") || lowerQuery.includes("sp 7") || lowerQuery.includes("dead-loads") || lowerQuery.includes("dead load")) {
      targetCollectionConfig = COLLECTION_MAP["sp-7"];
    } else if (lowerQuery.includes("aci")) {
      targetCollectionConfig = COLLECTION_MAP["ACI"];
    } else if (lowerQuery.includes("bs code") || lowerQuery.includes("bs-code")) {
      targetCollectionConfig = COLLECTION_MAP["BS Codes_Str"];
    } else if (lowerQuery.includes("eurocode") || lowerQuery.includes("euro code")) {
      targetCollectionConfig = COLLECTION_MAP["Euro Codes"];
    } else {
      targetCollectionConfig = COLLECTION_MAP["IS CODE 2"];
    }
  }

  // ── Step 2: Concurrent Pipeline Execution ─────────────────────
  const [dbResult, vectorResult, codeCollectionRetrieved] = await Promise.all([
    runDB ? runDatabasePipeline(query, departmentId) : Promise.resolve(null),
    runVector ? runVectorPipeline(query, departmentId, chatHistory) : Promise.resolve({ chunks: [], error: undefined }),
    (async () => {
      try {
        const { retrievalService } = require('../isCode/retrieval.service');
        return await retrievalService.retrieveRelevantChunks(targetCollectionConfig.collection, query, 12);
      } catch (err) {
        console.error(`[Orchestrator] ${targetCollectionConfig.sourceLabel} retrieval failed:`, err);
        return [];
      }
    })()
  ]);

  let isCodeChunks: any[] = [];
  if (codeCollectionRetrieved && codeCollectionRetrieved.length > 0) {
    isCodeChunks = codeCollectionRetrieved.map((r: any, idx: number) => ({
      content: `[Page ${r.pageNumber}] [Chapter ${r.chapter || ''}] [Section ${r.section || ''}]\n${r.text}`,
      source: `${r.source && r.source !== targetCollectionConfig.collection ? r.source : targetCollectionConfig.sourceLabel} (Page ${r.pageNumber})`,
      score: 1.0 - (idx * 0.01),
      semantic_score: 1.0,
      lexical_score: 1.0,
      section_path: `${r.chapter || ''} / ${r.section || ''} / ${r.subsection || ''}`,
      content_types: [r.contentType],
      chunk_index: idx,
      document_id: targetCollectionConfig.documentId,
      images: r.cloudinary_url ? [{
        url: r.cloudinary_url,
        caption: `Figure/Diagram from ${targetCollectionConfig.sourceLabel}, Page ${r.pageNumber}`,
        alt_text: `${targetCollectionConfig.sourceLabel} Diagram Page ${r.pageNumber}`
      }] : undefined,
    }));
  }

  // Combine code chunks with normal vector chunks
  const allVectorChunks = [...(vectorResult?.chunks || []), ...isCodeChunks];

  // ── Step 3: Merge Context ─────────────────────────────────────
  console.log(`[Orchestrator] DB result:`, dbResult ? `sql=${dbResult.sql}, rows=${dbResult.context?.rows?.length || 0}, error=${dbResult.error || 'none'}` : 'null (skipped)');
  console.log(`[Orchestrator] Vector result:`, vectorResult ? `chunks=${vectorResult.chunks?.length || 0}, error=${vectorResult.error || 'none'}` : 'null (skipped)');

  const mergedContext = mergeContext(
    dbResult?.context ?? null,
    allVectorChunks,
    chatHistory
  );

  const isCodeOrSp7Query = !!collectionName || lowerQuery.includes("is-code") || lowerQuery.includes("iscode") || lowerQuery.includes("is code") || lowerQuery.includes("dead-loads") || lowerQuery.includes("sp-7") || lowerQuery.includes("sp7") || lowerQuery.includes("sp 7") || lowerQuery.includes("aci") || lowerQuery.includes("bs code") || lowerQuery.includes("eurocode");

  if (isCodeOrSp7Query || isCodeChunks.length > 0) {
    mergedContext.formattedContext = `SYSTEM INSTRUCTION FOR THIS QUERY: You are an expert assistant. Rules: 1. Answer ONLY from retrieved context. 2. Never hallucinate. 3. Always cite page number. 4. Always cite section number. 5. If answer is unavailable, say: 'The requested information is not available in the provided documents.'\n\n` + mergedContext.formattedContext;
  }

  console.log(`[Orchestrator] Merged context length: ${mergedContext.formattedContext.length} chars`);

  // ── Step 4: Generate Answer ───────────────────────────────────
  const answerStream = generateAnswerStream(query, mergedContext, chatHistory);

  // ── Step 5: Return Full Result ────────────────────────────────
  return {
    answerStream,
    confidence: "HIGH", // Metadata will be yielded in the stream
    sources: [],
    intent,
    reasoning,
    pipeline: {
      database: {
        ran: runDB,
        sql: dbResult?.sql || "",
        rowCount: dbResult?.context?.rows?.length || 0,
        error: dbResult?.error,
        rows: dbResult?.context?.explanation?.includes("fallback") ? [] : (dbResult?.context?.rows || []),
        explanation: dbResult?.context?.explanation || "",
      },
      vector: {
        ran: runVector,
        chunkCount: vectorResult?.chunks?.length || 0,
        error: vectorResult?.error,
      },
    },
  };
}

// ────────────────────────────────────────────────────────────────────────────
// Private pipeline helpers
// ────────────────────────────────────────────────────────────────────────────

interface DBPipelineResult {
  context: DatabaseContext | null;
  sql?: string;
  error?: string;
}

async function runDatabasePipeline(
  query: string,
  departmentId?: string
): Promise<DBPipelineResult> {
  try {
    const { sql, explanation } = await generateSQLQuery(query, departmentId);
    console.log(`[Orchestrator:DB] Generated SQL: ${sql}`);
    console.log(`[Orchestrator:DB] Explanation: ${explanation}`);

    if (!sql || sql.trim() === "") {
      console.warn(`[Orchestrator:DB] No SQL generated for query: "${query}"`);
      throw new Error("The query generator could not produce a SQL statement for this question.");
    }

    const validation = validateAndSanitizeSQL(sql);
    if (!validation.isValid) {
      console.warn("[Orchestrator] SQL validation failed:", validation.error);
      throw new Error(`SQL validation blocked the query: ${validation.error}`);
    }

    const rows = await executeSQL(validation.sanitizedSql);
    console.log(`[Orchestrator:DB] Query returned ${Array.isArray(rows) ? rows.length : 0} rows`);

    return {
      context: {
        sql: validation.sanitizedSql,
        rows,
        explanation,
      },
      sql: validation.sanitizedSql,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Orchestrator] Database pipeline error:", msg);
    
    // Fallback logic: if it's an admin/hr, always try a direct ILIKE search as a last resort
    const queryLower = query.toLowerCase();
    const isAdminOrHr = departmentId && (departmentId.toLowerCase().includes("admin") || departmentId.toLowerCase().includes("hr"));
    
    if (isAdminOrHr) {
      console.log("[Orchestrator] Attempting fallback simple employee search...");
      try {
        if (queryLower.includes("all employee") || queryLower.includes("list") || queryLower.includes("all name")) {
          // General list query fallback
          const fallbackSql = `SELECT * FROM "Employee" LIMIT 50`;
          const fallbackRows = await executeSQL(fallbackSql);
          if (Array.isArray(fallbackRows) && fallbackRows.length > 0) {
            console.log(`[Orchestrator:DB] Fallback search returned ${fallbackRows.length} rows`);
            return {
              context: {
                sql: fallbackSql,
                rows: fallbackRows,
                explanation: "Used fallback general employee list query due to SQL generation/execution failure.",
              },
              sql: fallbackSql,
            };
          }
        } else {
          // Specific name search fallback
          const words = query.trim().split(/\s+/);
          const possibleName = words[words.length - 1].replace(/[^a-zA-Z]/g, '');
          
          if (possibleName.length > 2) {
            const fallbackSql = `SELECT * FROM "Employee" WHERE "name" ILIKE '%${possibleName}%' LIMIT 10`;
            const fallbackRows = await executeSQL(fallbackSql);
            if (Array.isArray(fallbackRows) && fallbackRows.length > 0) {
              console.log(`[Orchestrator:DB] Fallback search returned ${fallbackRows.length} rows`);
              return {
                context: {
                  sql: fallbackSql,
                  rows: fallbackRows,
                  explanation: "Used fallback keyword search due to SQL generation/execution failure.",
                },
                sql: fallbackSql,
              };
            }
          }
        }
      } catch (fallbackErr) {
        console.error("[Orchestrator] Fallback search also failed:", fallbackErr);
      }
    }

    return { context: null, sql: "", error: msg };
  }
}

interface VectorPipelineResult {
  chunks: VectorChunk[];
  error?: string;
}

async function runVectorPipeline(
  query: string,
  departmentId?: string,
  chatHistory: any[] = []
): Promise<VectorPipelineResult> {
  try {
    const result = await retrieveVectorContext(query, departmentId, chatHistory);
    return { chunks: result.chunks };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Orchestrator] Vector pipeline error:", msg);
    return { chunks: [], error: msg };
  }
}


