import { embeddingService } from './embedding.service';
import { qdrantService } from './qdrant.service';
import axios from 'axios';

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY || 'YOUR_OPENROUTER_API_KEY';
const GENERATION_MODEL = process.env.OPENROUTER_GENERATION_MODEL || 'meta-llama/llama-3.1-8b-instruct:free';

export class RetrievalService {
  /**
   * Given a user query, generates variations, creates embeddings,
   * performs hybrid search in Qdrant, and returns the top K chunks.
   */
  async retrieveRelevantChunks(collectionName: string, userQuery: string, topK: number = 8) {
    // 1. Generate Query Variations
    const variations = await this.generateQueryVariations(userQuery);
    const allQueries = [userQuery, ...variations];
    
    // 2. Perform Hybrid Search for each variation
    const allResults = [];
    for (const query of allQueries) {
      const vector = await embeddingService.embedText(query);
      // Fetch more than topK to allow good merging
      const results = await qdrantService.hybridSearch(collectionName, vector, query, 20);
      allResults.push(...results);
    }

    // 3. Deduplicate and Rerank
    const uniqueChunks = new Map<string, any>();
    allResults.forEach((chunk: any) => {
      // Simple deduplication based on chunkId
      if (!uniqueChunks.has(chunk.chunkId)) {
        uniqueChunks.set(chunk.chunkId, chunk);
      }
    });

    // If we want a strict reranker (like Cohere Rerank), we would call it here.
    // For now, we rely on the RRF scores from the hybrid search and the fact that 
    // highly relevant chunks appeared multiple times or with high scores.
    // Since we don't have the scores preserved in this simple deduplication, 
    // we will just take the first unique occurrences which corresponds to highest scores.
    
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
