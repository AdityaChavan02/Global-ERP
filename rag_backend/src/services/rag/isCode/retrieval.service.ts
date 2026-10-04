import { embeddingService } from './embedding.service';
import { qdrantService } from './qdrant.service';
import { hybridSearchTrack } from '../shared/pgVectorStore.service';
import prisma from '../../../prisma/client';
import axios from 'axios';

import { assertExternalAiAllowed } from "../../../config/externalAi";
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY || 'YOUR_OPENROUTER_API_KEY';
const GENERATION_MODEL = process.env.OPENROUTER_GENERATION_MODEL || 'meta-llama/llama-3.1-8b-instruct:free';

// This is the single shared query path for ALL 5 tracks (sp7, isCode,
// bsCodes, euroCodes, aci) - each track's own qdrant.service.ts hybridSearch
// is only reachable now as the error/empty-result fallback below.
const TABLE_MAP: Record<string, string> = {
  'sp_7': 'rag_vectors_sp7',
  'sp7': 'rag_vectors_sp7',
  'sp-7': 'rag_vectors_sp7',
  'is_code': 'rag_vectors_is_code',
  'iscode': 'rag_vectors_is_code',
  'IS CODE 2': 'rag_vectors_is_code',
  'bs_codes': 'rag_vectors_bs_codes',
  'bs_codes_str': 'rag_vectors_bs_codes',
  'BS Codes_Str': 'rag_vectors_bs_codes',
  'euro_codes': 'rag_vectors_euro_codes',
  'Euro Codes': 'rag_vectors_euro_codes',
  // Previously mapped to rag_vectors_is_code (bug from before ACI had its
  // own pgvector table) - ACI now gets its own table.
  'aci': 'rag_vectors_aci',
  'ACI': 'rag_vectors_aci',
};

export class RetrievalService {
  /**
   * Given a user query, generates embeddings, performs vector search on
   * Supabase pgvector tables (rag_vectors_sp7, rag_vectors_is_code, etc.),
   * and returns top K chunks.
   */
  async retrieveRelevantChunks(collectionName: string, userQuery: string, topK: number = 8) {
    try {
      const vector = await embeddingService.embedText(userQuery);
      const tableName = TABLE_MAP[collectionName] || 'rag_vectors_is_code';

      // Dense search + ILIKE keyword search merged via RRF - the pgvector
      // equivalent of qdrantService.hybridSearch (same RRF math, see
      // shared/pgVectorStore.service.ts).
      const pgvectorResults = await hybridSearchTrack(prisma, tableName, vector, userQuery, topK);

      if (pgvectorResults && pgvectorResults.length > 0) {
        console.log(`[RetrievalService] Retrieved ${pgvectorResults.length} chunks from local pgvector (${tableName})`);
        return pgvectorResults.map((r) => ({
          chunkId: r.chunk_id,
          text: r.text || '',
          source: collectionName,
          pageNumber: r.page_number || 1,
          chapter: r.chapter || '',
          section: r.section || '',
          subsection: r.subsection || '',
          contentType: r.content_type || 'TEXT',
          cloudinary_url: r.cloudinary_url || null,
        }));
      }
    } catch (pgErr) {
      console.warn(`[RetrievalService] pgvector search failed for ${collectionName}, falling back to Qdrant:`, pgErr);
    }

    // Fallback to Qdrant if pgvector returned empty or errored
    const variations = await this.generateQueryVariations(userQuery);
    const allQueries = [userQuery, ...variations];
    
    const allResults = [];
    for (const query of allQueries) {
      const vector = await embeddingService.embedText(query);
      const results = await qdrantService.hybridSearch(collectionName, vector, query, 20);
      allResults.push(...results);
    }

    const uniqueChunks = new Map<string, any>();
    allResults.forEach((chunk: any) => {
      if (!uniqueChunks.has(chunk.chunkId)) {
        uniqueChunks.set(chunk.chunkId, chunk);
      }
    });

    return Array.from(uniqueChunks.values()).slice(0, topK);
  }

  private async generateQueryVariations(query: string): Promise<string[]> {
    try {
      assertExternalAiAllowed("retrieval.service.ts");
      const response = await axios.post(
        'https://openrouter.ai/api/v1/chat/completions',
        {
          model: GENERATION_MODEL,
          messages: [
            {
              role: 'system',
              content: 'You are an expert query expansion system. Given a user query, generate 3 different variations of the query that mean the same thing but use different keywords or synonyms. Output ONLY the variations, one per line.'
            },
            {
              role: 'user',
              content: query
            }
          ]
        },
        {
          headers: {
            'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
            'Content-Type': 'application/json'
          }
        }
      );

      const content = response.data.choices[0].message.content;
      return content.split('\n').map((l: string) => l.replace(/^\d+\.\s*/, '').trim()).filter((l: string) => l.length > 0).slice(0, 3);
    } catch (err) {
      console.error('[RetrievalService] Failed to generate query variations:', err);
      return []; // fallback to no variations
    }
  }
}

export const retrievalService = new RetrievalService();
