import { embeddingService } from './embedding.service';
import { qdrantService } from './qdrant.service';
import prisma from '../../../prisma/client';
import axios from 'axios';

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY || 'YOUR_OPENROUTER_API_KEY';
const GENERATION_MODEL = process.env.OPENROUTER_GENERATION_MODEL || 'meta-llama/llama-3.1-8b-instruct:free';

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
  'aci': 'rag_vectors_is_code',
  'ACI': 'rag_vectors_is_code',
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
      const vecStr = `[${vector.join(',')}]`;

      const pgvectorResults: any[] = await prisma.$queryRawUnsafe(`
        SELECT point_id, source, section_path, text, page_number, cloudinary_url, 
               1 - (embedding <=> '${vecStr}'::vector) as score
        FROM "${tableName}"
        ORDER BY embedding <=> '${vecStr}'::vector
        LIMIT ${topK};
      `);

      if (pgvectorResults && pgvectorResults.length > 0) {
        console.log(`[RetrievalService] Retrieved ${pgvectorResults.length} chunks from Supabase pgvector (${tableName})`);
        return pgvectorResults.map((r: any) => ({
          chunkId: r.point_id,
          text: r.text || '',
          source: r.source || collectionName,
          pageNumber: r.page_number || 1,
          chapter: '',
          section: r.section_path || '',
          subsection: '',
          contentType: 'TEXT',
          cloudinary_url: r.cloudinary_url || null,
          score: Number(r.score || 0)
        }));
      }
    } catch (pgErr) {
      console.warn(`[RetrievalService] Supabase pgvector search failed for ${collectionName}, falling back to Qdrant:`, pgErr);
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
