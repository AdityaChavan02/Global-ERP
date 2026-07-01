import { OpenAI } from "openai";
import { pcaService } from "./pcaService";

const COHERE_API_KEY = process.env.COHERE_API_KEY || "YOUR_COHERE_API_KEY";
const COHERE_MODEL = process.env.COHERE_MODEL || "embed-english-v3.0";

const secondaryClient = new OpenAI({
  apiKey: process.env.VOYAGE_API_KEY || "YOUR_VOYAGE_API_KEY",
  baseURL: "https://api.voyageai.com/v1"
});
const SECONDARY_MODEL = process.env.VOYAGE_MODEL || "voyage-3";

const fallbackClient = new OpenAI({
  apiKey: process.env.OPENROUTER_API_KEY || "YOUR_OPENROUTER_API_KEY",
  baseURL: "https://openrouter.ai/api/v1",
});
const FALLBACK_MODEL = process.env.OPENROUTER_EMBEDDING_MODEL || "nvidia/llama-nemotron-embed-vl-1b-v2:free";
const MAX_RETRIES = 10;

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function embedWithRetry(text: string): Promise<number[]> {
  if (!text || text.trim().length === 0) {
    throw new Error("[EmbeddingService] Cannot embed an empty string.");
  }

  let attempt = 0;
  while (attempt < MAX_RETRIES) {
    try {
      const fallbackResponse = await fallbackClient.embeddings.create({
        model: FALLBACK_MODEL,
        input: text,
        encoding_format: "float"
      });
      const embedding = fallbackResponse.data?.[0]?.embedding;
      if (embedding) return embedding;
      throw new Error("Empty embedding from OpenRouter");
    } catch (error: any) {
      attempt++;
      console.warn(`[EmbeddingService] Attempt ${attempt} failed: ${error.message}`);
      
      if (attempt >= MAX_RETRIES) {
        throw new Error(`[EmbeddingService] Failed after ${MAX_RETRIES} attempts. Last error: ${error.message}`);
      }
      
      // Exponential backoff
      const waitTime = Math.pow(2, attempt) * 1000 + Math.random() * 1000;
      console.log(`[EmbeddingService] Waiting ${Math.round(waitTime)}ms before next retry...`);
      await delay(waitTime);
    }
  }
  throw new Error("[EmbeddingService] Unreachable block.");
}

export async function generateRawEmbedding(text: string): Promise<number[]> {
  return embedWithRetry(text);
}

export async function generateRawEmbeddings(texts: string[], batchDelayMs: number = 200): Promise<number[][]> {
  const results: number[][] = [];
  const BATCH_SIZE = 25; // Safe limit for Cohere and Voyage token limits

  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    const batch = texts.slice(i, i + BATCH_SIZE);
    let attempt = 0;
    let batchResults: number[][] | null = null;
    
    while (attempt < MAX_RETRIES) {
      try {
        const fallbackResponse = await fallbackClient.embeddings.create({
          model: FALLBACK_MODEL,
          input: batch as any,
          encoding_format: "float"
        });
        batchResults = fallbackResponse.data.map(d => d.embedding);
        break; // Success, break retry loop
      } catch (error: any) {
        attempt++;
        console.warn(`[EmbeddingService] Batch attempt ${attempt} failed: ${error.message}`);
        
        if (attempt >= MAX_RETRIES) {
          throw new Error(`[EmbeddingService] Batch failed after ${MAX_RETRIES} attempts. Last error: ${error.message}`);
        }
        
        const waitTime = Math.pow(2, attempt) * 1000 + Math.random() * 1000;
        console.log(`[EmbeddingService] Waiting ${Math.round(waitTime)}ms before next retry...`);
        await delay(waitTime);
      }
    }
    
    if (batchResults) {
      results.push(...batchResults);
    }
    
    console.log(`[EmbeddingService] Embedded ${Math.min(i + BATCH_SIZE, texts.length)}/${texts.length} chunks...`);
    if (i + BATCH_SIZE < texts.length && batchDelayMs > 0) {
      await delay(batchDelayMs); // Base delay between batches to respect rate limits
    }
  }
  return results;
}

export async function generateEmbedding(text: string): Promise<number[]> {
  const raw = await generateRawEmbedding(text);
  return pcaService.compress(raw);
}

export async function embedQuery(text: string): Promise<number[]> {
  const raw = await generateRawEmbedding(text);
  return pcaService.compress(raw);
}

export async function generateEmbeddings(texts: string[], batchDelayMs: number = 200): Promise<number[][]> {
  const raws = await generateRawEmbeddings(texts, batchDelayMs);
  return pcaService.compressBatch(raws);
}
