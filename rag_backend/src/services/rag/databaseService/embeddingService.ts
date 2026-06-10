import { OpenAI } from "openai";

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
      try {
        const cohereResponse = await fetch("https://api.cohere.ai/v1/embed", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${COHERE_API_KEY}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            texts: [text],
            model: COHERE_MODEL,
            input_type: "search_query"
          })
        });
        
        if (!cohereResponse.ok) {
          throw new Error(`Cohere API error: ${cohereResponse.statusText}`);
        }
        const data = await cohereResponse.json();
        return data.embeddings[0];
      } catch (primaryErr: any) {
        console.warn(`[EmbeddingService] Primary Cohere API failed (${primaryErr.status || primaryErr.message}). Falling back to Voyage AI...`);
        try {
          const secondaryResponse = await secondaryClient.embeddings.create({
            model: SECONDARY_MODEL,
            input: text,
            encoding_format: "float"
          });
          const embedding = secondaryResponse.data?.[0]?.embedding;
          if (embedding) return embedding;
          throw new Error("Empty embedding from Voyage AI");
        } catch (secondaryErr: any) {
          console.warn(`[EmbeddingService] Secondary Voyage AI API failed (${secondaryErr.status || secondaryErr.message}). Falling back to OpenRouter...`);
          const response = await fallbackClient.embeddings.create({
            model: FALLBACK_MODEL,
            input: text,
            encoding_format: "float"
          });
          return response.data?.[0]?.embedding;
        }
      }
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

export async function generateEmbedding(text: string): Promise<number[]> {
  return embedWithRetry(text);
}

export async function embedQuery(text: string): Promise<number[]> {
  return embedWithRetry(text);
}

export async function generateEmbeddings(texts: string[], batchDelayMs: number = 100): Promise<number[][]> {
  const results: number[][] = [];
  for (let i = 0; i < texts.length; i++) {
    results.push(await generateEmbedding(texts[i]));
    if (i < texts.length - 1 && batchDelayMs > 0) {
      await delay(batchDelayMs);
    }
  }
  return results;
}
