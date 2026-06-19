require('dotenv').config();
import { QdrantClient } from '@qdrant/js-client-rest';
import { ChunkMetadata } from './chunking.service';

const qdrantUrl = process.env.QDRANT_URL || "http://localhost:6333";
const qdrantApiKey = process.env.QDRANT_API_KEY || "";

export class QdrantService {
  private client: QdrantClient;
  public readonly collectionName = 'is_code_2026';

  constructor() {
    this.client = new QdrantClient({ url: qdrantUrl, apiKey: qdrantApiKey });
  }

  async ensureCollection(vectorSize: number = 1024) { // OpenRouter embeddings might be 1024 or 1536 depending on the model. Using 1536 for common sizes or 1024. Wait, Voyage-3 is 1024, Llama is typically 1024. Let's make it 1024 by default but it can be recreated.
    try {
      const collections = await this.client.getCollections();
      const exists = collections.collections.some(c => c.name === this.collectionName);

      if (!exists) {
        await this.client.createCollection(this.collectionName, {
          vectors: {
            size: vectorSize,
            distance: 'Cosine'
          }
        });

        // Create Payload Index for BM25-like full text search
        await this.client.createPayloadIndex(this.collectionName, {
          field_name: "text",
          field_schema: "text"
        });
        
        console.log(`[QdrantService] Created collection ${this.collectionName}`);
      }
    } catch (error) {
      console.error('[QdrantService] Failed to ensure collection:', error);
    }
  }

  async upsertChunks(chunks: ChunkMetadata[], vectors: number[][]) {
    if (chunks.length !== vectors.length) {
      throw new Error('Mismatched chunks and vectors length');
    }

    const points = chunks.map((chunk, i) => ({
      id: chunk.chunkId,
      vector: vectors[i],
      payload: {
        ...chunk
      }
    }));

    // Batch upsert to prevent payload too large errors
    const batchSize = 100;
    for (let i = 0; i < points.length; i += batchSize) {
      const batch = points.slice(i, i + batchSize);
      await this.client.upsert(this.collectionName, {
        wait: true,
        points: batch
      });
      console.log(`[QdrantService] Upserted batch ${i / batchSize + 1}`);
    }
  }

  /**
   * Hybrid Search: Performs dense vector search and full text keyword search,
   * then merges and reranks using Reciprocal Rank Fusion (RRF).
   */
  async hybridSearch(queryVector: number[], queryText: string, topK: number = 20) {
    // 1. Dense Search
    const denseResults = await this.client.search(this.collectionName, {
      vector: queryVector,
      limit: topK,
      with_payload: true,
    });

    // 2. Keyword Search (BM25 equivalent using payload text index)
    const keywordResults = await this.client.scroll(this.collectionName, {
      filter: {
        must: [
          {
            key: "text",
            match: {
              text: queryText
            }
          }
        ]
      },
      limit: topK,
      with_payload: true,
      with_vector: false
    });

    // Merge using RRF (Reciprocal Rank Fusion)
    const scores = new Map<string, { score: number, payload: any }>();
    const k = 60; // RRF constant

    denseResults.forEach((res, rank) => {
      const id = String(res.id);
      const rrfScore = 1 / (k + rank + 1);
      scores.set(id, { score: rrfScore, payload: res.payload });
    });

    keywordResults.points.forEach((res, rank) => {
      const id = String(res.id);
      const rrfScore = 1 / (k + rank + 1);
      if (scores.has(id)) {
        scores.get(id)!.score += rrfScore;
      } else {
        scores.set(id, { score: rrfScore, payload: res.payload });
      }
    });

    // Sort by combined score
    const merged = Array.from(scores.values()).sort((a, b) => b.score - a.score);
    return merged.slice(0, topK).map(item => item.payload);
  }
}

export const qdrantService = new QdrantService();

