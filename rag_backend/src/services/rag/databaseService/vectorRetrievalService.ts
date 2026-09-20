import { QdrantClient } from "@qdrant/js-client-rest";
import { embedQuery } from "./embeddingService";
import {
  searchGeneralDense,
  scrollGeneralNeighbors,
  scrollGeneralImages,
  getGeneralChunksBySource,
  listGeneralSources,
  deleteGeneralBySource,
} from "./pgVectorGeneralService";

export interface VectorChunk {
  content: string;
  source: string;
  score: number;
  semantic_score: number;
  lexical_score: number;
  section_path: string;
  content_types: string[];
  chunk_index: number;
  document_id: string;
  images?: {
    url: string;
    bbox?: number[];
    width?: number;
    height?: number;
    surrounding_text?: string;
    page?: number;
    alt_text?: string;
    caption?: string;
    text_before?: string;
    text_after?: string;
    nearby_headings?: string[];
  }[];
}

// Left in place, unused, for reference - this service now stores/queries
// vectors via Postgres/pgvector (see pgVectorGeneralService.ts) instead of Qdrant.
const qdrantUrl = process.env.QDRANT_URL || "http://localhost:6333";
const qdrantCollection = process.env.QDRANT_COLLECTION || "vault_rag_openrouter";
const qdrantApiKey = process.env.QDRANT_API_KEY || "";
const qdrant = new QdrantClient({ url: qdrantUrl, apiKey: qdrantApiKey });

const RETRIEVAL_CANDIDATES = parseInt(process.env.RETRIEVAL_CANDIDATES || "40", 10);
const RERANK_TOP_K = parseInt(process.env.RERANK_TOP_K || "5", 10);
const NEIGHBOR_WINDOW = parseInt(process.env.NEIGHBOR_WINDOW || "1", 10);

/**
 * Native vector retrieval without custom lexical KNN reranking
 */

export async function retrieveVectorContext(
  query: string, 
  departmentId?: string, 
  chatHistory: any[] = []
): Promise<{ chunks: VectorChunk[] }> {
  try {
    // 1. Context-aware search: Append recent chat history to query to improve embedding
    let contextualQuery = query;
    if (chatHistory && chatHistory.length > 0) {
      const recentContext = chatHistory.slice(-3).map(m => `${m.role}: ${m.content}`).join("\n");
      contextualQuery = `${recentContext}\nUser Query: ${query}`;
    }

    const queryVector = await embedQuery(contextualQuery);

    // 2. Initial Semantic Retrieval (Postgres/pgvector - was: Qdrant dense search)
    const searchResult = await searchGeneralDense(queryVector, departmentId, RETRIEVAL_CANDIDATES);

    let candidates: VectorChunk[] = searchResult.map(result => {
      const text = result.text || "";
      const semanticScore = result.score ?? 0;

      // Native semantic score only (hybrid lexical removed per user request)
      const finalScore = semanticScore;

      return {
        content: text,
        source: result.source || "Unknown",
        score: finalScore,
        semantic_score: semanticScore,
        lexical_score: 0,
        section_path: result.section_path || "",
        content_types: (result.content_types as string[]) || ["text"],
        chunk_index: result.chunk_index ?? 0,
        document_id: result.document_id || "",
        images: (result.images as any[]) || undefined
      };
    });

    // 3. Hybrid Reranking
    candidates.sort((a, b) => b.score - a.score);
    let topChunks = candidates.slice(0, RERANK_TOP_K);

    // 4. Neighbor Chunk Expansion
    const expandedChunks: VectorChunk[] = [];
    const seenChunkIds = new Set<string>();
    const seenDocumentIds = new Set<string>();

    for (const chunk of topChunks) {
      const chunkId = `${chunk.document_id}_${chunk.chunk_index}`;
      if (!seenChunkIds.has(chunkId)) {
        expandedChunks.push(chunk);
        seenChunkIds.add(chunkId);
      }

      // Fetch neighbors if needed (Postgres/pgvector - was: Qdrant scroll)
      if (NEIGHBOR_WINDOW > 0 && chunk.document_id) {
        const neighborRows = await scrollGeneralNeighbors(
          chunk.document_id,
          Math.max(0, chunk.chunk_index - NEIGHBOR_WINDOW),
          chunk.chunk_index + NEIGHBOR_WINDOW,
          NEIGHBOR_WINDOW * 2 + 1
        );

        for (const pt of neighborRows) {
          const nIndex = pt.chunk_index as number;
          const nId = `${chunk.document_id}_${nIndex}`;
          if (!seenChunkIds.has(nId)) {
            expandedChunks.push({
              content: pt.text || "",
              source: pt.source || "Unknown",
              score: chunk.score * 0.9, // neighbors get slightly lower score
              semantic_score: chunk.semantic_score,
              lexical_score: 0,
              section_path: pt.section_path || "",
              content_types: (pt.content_types as string[]) || ["text"],
              chunk_index: nIndex,
              document_id: chunk.document_id,
              images: (pt.images as any[]) || undefined
            });
            seenChunkIds.add(nId);
          }
        }
      }
      seenDocumentIds.add(chunk.document_id);
    }

    // Fetch all image chunks for the retrieved documents to ensure images are included
    for (const docId of seenDocumentIds) {
      if (docId) {
        try {
          const imgRows = await scrollGeneralImages(docId, 20);

          for (const pt of imgRows) {
            const nId = `${docId}_image_${pt.chunk_id}`;
            if (!seenChunkIds.has(nId)) {
              expandedChunks.push({
                content: pt.text || "",
                source: pt.source || "Unknown",
                score: 1.0, // Image chunks get high score so they aren't filtered out
                semantic_score: 1.0,
                lexical_score: 0,
                section_path: pt.section_path || "",
                content_types: (pt.content_types as string[]) || ["image"],
                chunk_index: -1,
                document_id: docId,
                images: (pt.images as any[]) || undefined
              });
              seenChunkIds.add(nId);
            }
          }
        } catch (err) {
          console.warn(`[VectorRetrievalService] Failed to fetch images for doc ${docId}`);
        }
      }
    }

    // Re-sort by document_id and chunk_index to keep text contiguous
    expandedChunks.sort((a, b) => {
      if (a.document_id === b.document_id) {
        return a.chunk_index - b.chunk_index;
      }
      return b.score - a.score;
    });

    return { chunks: expandedChunks };
  } catch (err) {
    console.error("[VectorRetrievalService] Failed to retrieve context natively:", err);
    return { chunks: [] };
  }
}

export async function getChunksBySource(sourceName: string): Promise<VectorChunk[]> {
  try {
    const rows = await getGeneralChunksBySource(sourceName, 1000);

    return rows.map(pt => ({
      content: pt.text || "",
      source: pt.source || "Unknown",
      score: 1.0,
      semantic_score: 1.0,
      lexical_score: 1.0,
      section_path: pt.section_path || "",
      content_types: (pt.content_types as string[]) || ["text"],
      chunk_index: pt.chunk_index ?? 0,
      document_id: pt.document_id || ""
    })).sort((a, b) => a.chunk_index - b.chunk_index);
  } catch (err) {
    console.error(`[VectorRetrievalService] Failed to get chunks for source ${sourceName}:`, err);
    return [];
  }
}

export async function listSources(): Promise<string[]> {
  try {
    return await listGeneralSources();
  } catch (err) {
    console.error("[VectorRetrievalService] Failed to list sources:", err);
    return [];
  }
}

export async function deleteSource(sourceName: string): Promise<boolean> {
  try {
    return await deleteGeneralBySource(sourceName);
  } catch (err) {
    console.error(`[VectorRetrievalService] Failed to delete source ${sourceName}:`, err);
    return false;
  }
}
