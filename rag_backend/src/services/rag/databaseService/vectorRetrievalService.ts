import { QdrantClient } from "@qdrant/js-client-rest";
import { embedQuery } from "./embeddingService";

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
    
    let filter;
    if (departmentId) {
      filter = {
        must: [
          { key: "department_id", match: { value: departmentId } }
        ]
      };
    }

    // 2. Initial Semantic Retrieval
    const searchResult = await qdrant.search(qdrantCollection, {
      vector: queryVector,
      limit: RETRIEVAL_CANDIDATES,
      filter: filter,
      with_payload: true
    });

    let candidates: VectorChunk[] = searchResult.map(result => {
      const text = (result.payload?.text as string) || "";
      const semanticScore = result.score;
      
      // Native semantic score only (hybrid lexical removed per user request)
      const finalScore = semanticScore;

      return {
        content: text,
        source: (result.payload?.source as string) || "Unknown",
        score: finalScore,
        semantic_score: semanticScore,
        lexical_score: 0,
        section_path: (result.payload?.section_path as string) || "",
        content_types: (result.payload?.content_types as string[]) || ["text"],
        chunk_index: (result.payload?.chunk_index as number) || 0,
        document_id: (result.payload?.document_id as string) || "",
        images: (result.payload?.images as any[]) || undefined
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

      // Fetch neighbors if needed
      if (NEIGHBOR_WINDOW > 0 && chunk.document_id) {
        const neighborsResult = await qdrant.scroll(qdrantCollection, {
          filter: {
            must: [
              { key: "document_id", match: { value: chunk.document_id } },
              { key: "chunk_index", range: { gte: Math.max(0, chunk.chunk_index - NEIGHBOR_WINDOW), lte: chunk.chunk_index + NEIGHBOR_WINDOW } }
            ]
          },
          limit: NEIGHBOR_WINDOW * 2 + 1,
          with_payload: true
        });

        for (const pt of neighborsResult.points) {
          const nIndex = pt.payload?.chunk_index as number;
          const nId = `${chunk.document_id}_${nIndex}`;
          if (!seenChunkIds.has(nId)) {
            expandedChunks.push({
              content: (pt.payload?.text as string) || "",
              source: (pt.payload?.source as string) || "Unknown",
              score: chunk.score * 0.9, // neighbors get slightly lower score
              semantic_score: chunk.semantic_score,
              lexical_score: 0,
              section_path: (pt.payload?.section_path as string) || "",
              content_types: (pt.payload?.content_types as string[]) || ["text"],
              chunk_index: nIndex,
              document_id: chunk.document_id,
              images: (pt.payload?.images as any[]) || undefined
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
          const imgResult = await qdrant.scroll(qdrantCollection, {
            filter: {
              must: [
                { key: "document_id", match: { value: docId } },
                { key: "is_image_entry", match: { value: true } }
              ]
            },
            limit: 20,
            with_payload: true
          });

          for (const pt of imgResult.points) {
            const nId = `${docId}_image_${pt.id}`;
            if (!seenChunkIds.has(nId)) {
              expandedChunks.push({
                content: (pt.payload?.text as string) || "",
                source: (pt.payload?.source as string) || "Unknown",
                score: 1.0, // Image chunks get high score so they aren't filtered out
                semantic_score: 1.0,
                lexical_score: 0,
                section_path: (pt.payload?.section_path as string) || "",
                content_types: (pt.payload?.content_types as string[]) || ["image"],
                chunk_index: -1,
                document_id: docId,
                images: (pt.payload?.images as any[]) || undefined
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
    const result = await qdrant.scroll(qdrantCollection, {
      filter: {
        must: [
          { key: "source", match: { value: sourceName } }
        ]
      },
      limit: 1000,
      with_payload: true
    });

    return result.points.map(pt => ({
      content: (pt.payload?.text as string) || "",
      source: (pt.payload?.source as string) || "Unknown",
      score: 1.0,
      semantic_score: 1.0,
      lexical_score: 1.0,
      section_path: (pt.payload?.section_path as string) || "",
      content_types: (pt.payload?.content_types as string[]) || ["text"],
      chunk_index: (pt.payload?.chunk_index as number) || 0,
      document_id: (pt.payload?.document_id as string) || ""
    })).sort((a, b) => a.chunk_index - b.chunk_index);
  } catch (err) {
    console.error(`[VectorRetrievalService] Failed to get chunks for source ${sourceName}:`, err);
    return [];
  }
}

export async function listSources(): Promise<string[]> {
  try {
    // A simplified way to get unique sources if Qdrant doesn't support distinct aggregates directly
    // Usually, we keep a separate metadata collection or rely on small scroll limits.
    // For this rewrite, we'll scroll and extract unique sources.
    const result = await qdrant.scroll(qdrantCollection, {
      limit: 10000,
      with_payload: true
    });
    
    const sources = new Set<string>();
    for (const pt of result.points) {
      if (pt.payload?.source) {
        sources.add(pt.payload.source as string);
      }
    }
    
    return Array.from(sources);
  } catch (err) {
    console.error("[VectorRetrievalService] Failed to list sources:", err);
    return [];
  }
}

export async function deleteSource(sourceName: string): Promise<boolean> {
  try {
    await qdrant.delete(qdrantCollection, {
      wait: true,
      filter: {
        must: [
          { key: "source", match: { value: sourceName } }
        ]
      }
    });
    return true;
  } catch (err) {
    console.error(`[VectorRetrievalService] Failed to delete source ${sourceName}:`, err);
    return false;
  }
}
