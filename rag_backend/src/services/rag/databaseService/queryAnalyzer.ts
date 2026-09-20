import OpenAI from "openai";

export const QUERY_MAX_LENGTH = 500; // Trigger IDE TS server refresh

const primaryClient = new OpenAI({
  apiKey: process.env.GROQ_API_KEY || "YOUR_GROQ_API_KEY",
  baseURL: "https://api.groq.com/openai/v1"
});
const PRIMARY_MODEL = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";

const secondaryClient = new OpenAI({
  apiKey: process.env.CEREBRAS_API_KEY || "YOUR_CEREBRAS_API_KEY",
  baseURL: "https://api.cerebras.ai/v1"
});
const SECONDARY_MODEL = process.env.CEREBRAS_MODEL || "gpt-oss-120b";

const fallbackClient = new OpenAI({
  apiKey: process.env.OPENROUTER_API_KEY || "YOUR_OPENROUTER_API_KEY",
  baseURL: "https://openrouter.ai/api/v1"
});
const FALLBACK_MODEL = process.env.OPENROUTER_GENERATION_MODEL || "meta-llama/llama-3.1-8b-instruct:free";

export type QueryIntent = "DATABASE" | "DOCUMENT" | "HYBRID" | "GENERAL" | "DATA_IMPORT";

export function sanitizeQuery(input: unknown): string {
  if (typeof input !== "string") {
    return "";
  }

  return input
    .normalize("NFKC")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, QUERY_MAX_LENGTH);
}

export function isQueryCandidate(question: string): boolean {
  if (!question) {
    return false;
  }
  return true;
}

export function isPrivilegedEmployeeDepartment(departmentId?: string | null): boolean {
  if (!departmentId) {
    return false;
  }

  const normalized = departmentId.toLowerCase().replace(/[^a-z0-9]+/g, "");
  return normalized.includes("admin") || normalized.includes("hr") || normalized.includes("procurement") || normalized.includes("export");
}

const INTENT_PROMPT = `
You are a routing assistant for a corporate RAG (Retrieval-Augmented Generation) system.
Classify the user's query into one of the following intents:
- "DATABASE": For queries asking for specific structured records from tables (e.g., onboarding forms, specific asset assignments, vendor details, employee records).
- "DOCUMENT": For queries asking for unstructured knowledge, company policies, guidelines, or textual information.
- "HYBRID": For queries asking for a combination of both (e.g., asset details AND IT guidelines), OR when a user asks for a COMPLETE PROFILE or ALL DETAILS of an entity (e.g., "Show me all details of employee John Doe", "Give me the complete employee profile"). A complete profile requires pulling from all database tables and vector documents.
- "GENERAL": For casual greetings or general conversational queries not related to company data (e.g. "hi", "how are you").
- "DATA_IMPORT": When the user explicitly requests to save, insert, or import uploaded spreadsheet data into the database (e.g., "save this data in the database", "import this sheet to the postgres database").

IMPORTANT: Users may have typos, shorthand, poor grammar, or incomplete queries (e.g., "employe", "rahool", "emp 102"). ALWAYS infer their intent and route them to DATABASE, DOCUMENT, or HYBRID based on the likely subject matter. Do NOT classify a query as GENERAL just because it is poorly formatted.

Return ONLY a valid JSON object with:
- "intent": "DATABASE" | "DOCUMENT" | "HYBRID" | "GENERAL" | "DATA_IMPORT"
- "reasoning": A brief explanation of why this intent was chosen.

Examples:
- "Give me the onboarding form for this candidate." -> "DATABASE"
- "Give me employe details of Rahul." -> "DATABASE"
- "Show Rahuls onboarding form." -> "DATABASE"
- "Asset assign to rahul sharma." -> "DATABASE"
- "Has rahul epf done?" -> "DATABASE"
- "Show nomination details for rahool." -> "DATABASE"
- "What is the company's leave policy?" -> "DOCUMENT"
- "Show the asset details assigned to John Doe and related IT guidelines." -> "HYBRID"
- "Show me all details of employee John Doe." -> "HYBRID"
- "Give me the complete employee profile." -> "HYBRID"
- "Give complete profile of employee ID 102." -> "HYBRID"
- "save this data in the database" -> "DATA_IMPORT"
- "import the excel file to postgres" -> "DATA_IMPORT"
- "Hi, how are you?" -> "GENERAL"
`;

export async function analyzeQuery(query: string, departmentId?: string): Promise<{ intent: QueryIntent; reasoning: string }> {
  try {
    // Hardcoded check for DATA_IMPORT intent to bypass LLM unreliability
    if (/save.*data.*data\s*base/i.test(query) || /import.*data\s*base/i.test(query) || /import.*postgres/i.test(query) || /save.*file.*data\s*base/i.test(query)) {
      return {
        intent: "DATA_IMPORT",
        reasoning: "Matched hardcoded regular expression for data import.",
      };
    }

    let responseContent: string | null = null;
    let retries = 3;
    let delayMs = 1000;

    while (retries > 0) {
      try {
        let completion;
        try {
          completion = await primaryClient.chat.completions.create({
            model: PRIMARY_MODEL,
            messages: [
              { role: "system", content: INTENT_PROMPT },
              { role: "user", content: query }
            ],
            temperature: 0.1,
            response_format: { type: "json_object" }
          });
        } catch (primaryErr: any) {
          console.warn(`[queryAnalyzer] Primary Groq API failed (${primaryErr.status || primaryErr.message}). Falling back to Cerebras...`);
          try {
            completion = await secondaryClient.chat.completions.create({
              model: SECONDARY_MODEL,
              messages: [
                { role: "system", content: INTENT_PROMPT },
                { role: "user", content: query }
              ],
              temperature: 0.1,
              response_format: { type: "json_object" }
            });
          } catch (secondaryErr: any) {
            console.warn(`[queryAnalyzer] Secondary Cerebras API failed (${secondaryErr.status || secondaryErr.message}). Falling back to OpenRouter...`);
            completion = await fallbackClient.chat.completions.create({
              model: FALLBACK_MODEL,
              messages: [
                { role: "system", content: INTENT_PROMPT },
                { role: "user", content: query }
              ],
              temperature: 0.1
            });
          }
        }

        responseContent = completion.choices[0]?.message?.content || null;
        break;
      } catch (err: any) {
        if (err.status === 429 && retries > 1) {
          console.warn(`[queryAnalyzer] Rate limited (429). Retrying in ${delayMs}ms...`);
          await new Promise(resolve => setTimeout(resolve, delayMs));
          retries--;
          delayMs *= 2;
        } else {
          throw err;
        }
      }
    }

    if (!responseContent) {
      return { intent: "HYBRID", reasoning: "No response from LLM, defaulting to HYBRID." };
    }

    const parsed = JSON.parse(responseContent);
    const intent = parsed.intent as QueryIntent;
    
    if (["DATABASE", "DOCUMENT", "HYBRID", "GENERAL", "DATA_IMPORT"].includes(intent)) {
      return {
        intent: intent,
        reasoning: parsed.reasoning || "No reasoning provided.",
      };
    }
    
    return { intent: "HYBRID", reasoning: "Invalid intent from LLM, defaulting to HYBRID." };
  } catch (err) {
    console.error("[queryAnalyzer] Error analyzing query intent:", err);
    return {
      intent: "HYBRID",
      reasoning: "Error analyzing query intent, defaulting to HYBRID.",
    };
  }
}
