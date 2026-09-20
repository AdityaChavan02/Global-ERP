process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";

import axios from "axios";
import { pcaService } from "./pcaService";

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY || "YOUR_OPENROUTER_API_KEY";
const OPENROUTER_EMBEDDING_MODEL = process.env.OPENROUTER_EMBEDDING_MODEL || "nvidia/llama-nemotron-embed-vl-1b-v2:free";
const MAX_RETRIES = 5;

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function embedWithRetry(text: string): Promise<number[]> {
  if (!text || text.trim().length === 0) {
    throw new Error("[EmbeddingService] Cannot embed an empty string.");
  }

  let attempt = 0;
  while (attempt < MAX_RETRIES) {
    try {
      const response = await axios.post(
        "https://openrouter.ai/api/v1/embeddings",
        {
          model: OPENROUTER_EMBEDDING_MODEL,
          input: text,
        },
        {
          headers: {
            Authorization: `Bearer ${OPENROUTER_API_KEY}`,
            "Content-Type": "application/json",
          },
          timeout: 15000,
        }
      );

      const embedding = response.data?.data?.[0]?.embedding;
      if (embedding && Array.isArray(embedding)) {
        return embedding;
      }
      throw new Error("Invalid or empty embedding response from OpenRouter");
    } catch (error: any) {
      attempt++;
      const errDetail = error.response?.data?.error?.message || error.message;
      console.warn(`[EmbeddingService] Attempt ${attempt} failed: ${errDetail}`);
      
      if (attempt >= MAX_RETRIES) {
        throw new Error(`[EmbeddingService] Failed after ${MAX_RETRIES} attempts. Last error: ${errDetail}`);
      }
      
      const waitTime = Math.pow(2, attempt) * 500 + Math.random() * 500;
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

  for (let i = 0; i < texts.length; i++) {
    const emb = await embedWithRetry(texts[i]);
    results.push(emb);
    if (i < texts.length - 1 && batchDelayMs > 0) {
      await delay(batchDelayMs);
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
