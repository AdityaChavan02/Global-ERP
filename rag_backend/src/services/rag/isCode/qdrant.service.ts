require('dotenv').config();
import { QdrantClient } from '@qdrant/js-client-rest';
import { ChunkMetadata } from './chunking.service';
import { pcaService } from '../databaseService/pcaService';

const qdrantUrl = process.env.QDRANT_URL || "http://localhost:6333";
const qdrantApiKey = process.env.QDRANT_API_KEY || "";

export class QdrantService {
  private client: QdrantClient;
  constructor() {
    this.client = new QdrantClient({ url: qdrantUrl, apiKey: qdrantApiKey });
  }

  async ensureCollection(collectionName: string, vectorSize: number = pcaService.isEnabled() ? pcaService.getTargetDimensions() : pcaService.getOriginalDimensions()) { 
    try {
      const collections = await this.client.getCollections();
      const exists = collections.collections.some(c => c.name === collectionName);

      if (!exists) {
        await this.client.createCollection(collectionName, {
          vectors: {
            size: vectorSize,
            distance: 'Cosine'
          }
        });

        // Create Payload Index for BM25-like full text search
        await this.client.createPayloadIndex(collectionName, {
          field_name: "text",
          field_schema: "text"
        });
        
        console.log(`[QdrantService] Created collection ${collectionName}`);
      }
    } catch (error) {
      console.error('[QdrantService] Failed to ensure collection:', error);
    }
  }

  async upsertChunks(collectionName: string, chunks: ChunkMetadata[], vectors: number[][]) {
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
      await this.client.upsert(collectionName, {
        wait: true,
        points: batch
      });
      console.log(`[QdrantService] Upserted batch ${i / batchSize + 1} to ${collectionName}`);
    }
  }

  /**
   * Hybrid Search: Performs dense vector search and full text keyword search,
   * then merges and reranks using Reciprocal Rank Fusion (RRF).
   */
  async hybridSearch(collectionName: string, queryVector: number[], queryText: string, topK: number = 20) {
    // 1. Dense Search
    const denseResults = await this.client.search(collectionName, {
      vector: queryVector,
      limit: topK,
      with_payload: true,
    });

    // 2. Keyword Search (BM25 equivalent using payload text index)
    const keywordResults = await this.client.scroll(collectionName, {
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

