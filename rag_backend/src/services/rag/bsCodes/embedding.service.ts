import { generateEmbedding, generateEmbeddings, embedQuery } from '../databaseService/embeddingService';

export class EmbeddingService {
  /**
   * Generates a vector embedding for a single text chunk.
   */
  async embedText(text: string): Promise<number[]> {
    return embedQuery(text);
  }

  /**
   * Generates embeddings for multiple chunks sequentially with delay.
   */
  async embedTexts(texts: string[]): Promise<number[][]> {
    return generateEmbeddings(texts, 200); // 200ms delay to avoid rate limits
  }
}

export const embeddingService = new EmbeddingService();
