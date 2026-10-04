import OpenAI from "openai";
import { getSchemaAsPromptContext } from "./databaseSchemaProvider";

import { externalAiFetch } from "../../../config/externalAi";
const primaryClient = new OpenAI({
  fetch: externalAiFetch,
  apiKey: process.env.GROQ_API_KEY || "YOUR_GROQ_API_KEY",
  baseURL: "https://api.groq.com/openai/v1"
});
const PRIMARY_MODEL = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";

const secondaryClient = new OpenAI({
  fetch: externalAiFetch,
  apiKey: process.env.CEREBRAS_API_KEY || "YOUR_CEREBRAS_API_KEY",
  baseURL: "https://api.cerebras.ai/v1"
});
const SECONDARY_MODEL = process.env.CEREBRAS_MODEL || "gpt-oss-120b";

const fallbackClient = new OpenAI({
  fetch: externalAiFetch,
  apiKey: process.env.OPENROUTER_API_KEY || "YOUR_OPENROUTER_API_KEY",
  baseURL: "https://openrouter.ai/api/v1"
});
const FALLBACK_MODEL = process.env.OPENROUTER_GENERATION_MODEL || "nvidia/nemotron-3-super-120b-a12b:free";

const SQL_GENERATION_PROMPT = `
You are an expert PostgreSQL developer and data analyst.
Your task is to generate a valid PostgreSQL query to answer the user's question based ONLY on the provided schema.

### Database Schema
{SCHEMA}

### Rules
1. Return ONLY a valid JSON object with exactly one key: "sql".
2. The "sql" key must contain the raw PostgreSQL query string. Do not use markdown code blocks inside the JSON.
3. If the question cannot be answered using the provided schema, return an empty string for "sql".
4. **CRITICAL: EVERY SINGLE column name in your query MUST be wrapped in double-quotes.** PostgreSQL folds unquoted identifiers to lowercase, which causes 'column does not exist' errors. Example: write \`AA."employeeId"\` and \`e."candidateId"\`. Do not write \`AA.employeeId\`. This applies to SELECT, WHERE, JOIN, and GROUP BY clauses.
6. **DEPARTMENT ISOLATION IS ALREADY ENFORCED:**
   - The {SCHEMA} provided above has ALREADY been securely filtered to only include tables that the current user ({DEPARTMENT}) is allowed to access.
   - You MUST CONFIDENTLY generate SQL queries against any table listed in the {SCHEMA} without worrying about department access violations.
   - Do NOT refuse to generate a query. If the tables exist in the schema, use them.
7. If the user asks for a complete profile or "all details" of an entity, you MUST retrieve ALL available information. Generate a query using \`SELECT * FROM primary_table\` and use LEFT JOINs to join ALL related child tables (e.g., family, education, employment_history). Do NOT manually select just a few columns-return everything available so the user gets a comprehensive answer. DO NOT use complex JSON aggregation functions like \`json_agg\` or \`jsonb_build_object\` as they often cause syntax errors. Returning multiple rows for a single entity is perfectly fine.
8. **FUZZY MATCHING, TYPOS & BROAD SEARCH (CRITICAL)**: Users often misspell names, use shorthand, or provide partial information like just a phone number, surname, or partial ID.
   - DO NOT use exact matching (\`=\`) for text fields like names, emails, or IDs unless absolutely certain.
   - ALWAYS use PostgreSQL's \`ILIKE '%SearchTerm%'\` to handle typos or partial matches.
   - **Broad Column Search**: If the user provides partial info (e.g., "9823456789", "rahool", "102"), you MUST construct a broad \`WHERE\` clause that checks ALL potentially relevant columns using \`OR\`.
     * Example for Employee: \`WHERE "name" ILIKE '%102%' OR "EMPNO" ILIKE '%102%' OR "presentMobile" ILIKE '%102%' OR "presentEmail" ILIKE '%102%'\`
     * Example for Vendor: \`WHERE "vendorName" ILIKE '%Blue Ocean%' OR "companyName" ILIKE '%Blue Ocean%' OR "phone" ILIKE '%Blue Ocean%' OR "email" ILIKE '%Blue Ocean%'\`
   - **Suffix Stripping**: Strip common corporate suffixes like "LLP", "Pvt", "Ltd", "Inc" from the search term in your \`ILIKE\` queries to maximize match rates.
   - **Entity Extraction**: If the user's query is a full sentence or asks for specific fields, DO NOT put the entire sentence into the \`ILIKE\` clause! Extract ONLY the core entity name. To maximize match rates, use the SHORTEST DISTINCT ROOT NAME (e.g., if user says "Blue Ocean Logistics", extract ONLY "Blue Ocean" to avoid pluralization mismatches like "Logistic" vs "Logistics"). STRIP OUT ALL formatting instructions like "in table format", "export", "all details", "show me", etc.
   - **JSON Columns**: If the user asks for information that lives inside a JSON column (like \`registrationData\`, \`bankDetails\`, \`companyProfile\`, etc.), you MUST \`SELECT\` the ENTIRE JSON column (e.g., \`SELECT "registrationData"\`). DO NOT try to extract specific JSON keys (like \`->>'ifsc'\`) because you do not know the exact JSON schema. The downstream system will parse the whole JSON and answer the user.
   - Never assume the user's input maps to only one specific column. Search intelligently across any column that could hold that value.
`;

export async function generateSQLQuery(query: string, departmentId?: string): Promise<{ sql: string, explanation: string }> {
  try {
    const schema = getSchemaAsPromptContext(departmentId);
    const prompt = SQL_GENERATION_PROMPT
      .replace("{SCHEMA}", schema)
      .replace("{DEPARTMENT}", departmentId || "null");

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
              { role: "system", content: prompt },
              { role: "user", content: query }
            ],
            temperature: 0.1,
            max_tokens: 1500
          });
        } catch (primaryErr: any) {
          console.warn(`[DatabaseQueryGenerator] Primary Groq API failed (${primaryErr.status || primaryErr.message}). Falling back to Cerebras...`);
          try {
            completion = await secondaryClient.chat.completions.create({
              model: SECONDARY_MODEL,
              messages: [
                { role: "system", content: prompt },
                { role: "user", content: query }
              ],
              temperature: 0.1,
              max_tokens: 1500
            });
          } catch (secondaryErr: any) {
            console.warn(`[DatabaseQueryGenerator] Secondary Cerebras API failed (${secondaryErr.status || secondaryErr.message}). Falling back to OpenRouter...`);
            completion = await fallbackClient.chat.completions.create({
              model: FALLBACK_MODEL,
              messages: [
                { role: "system", content: prompt },
                { role: "user", content: query }
              ],
              temperature: 0.1,
              max_tokens: 1500
            });
          }
        }
        
        responseContent = completion.choices[0]?.message?.content || null;
        break; // Success, break out of retry loop
      } catch (err: any) {
        if (err.status === 429 && retries > 1) {
          console.warn(`[DatabaseQueryGenerator] Rate limited (429). Retrying in ${delayMs}ms...`);
          await new Promise(resolve => setTimeout(resolve, delayMs));
          retries--;
          delayMs *= 2; // Exponential backoff
        } else {
          throw err; // Re-throw if it's not a 429 or we're out of retries
        }
      }
    }

    if (!responseContent) {
      return { sql: "", explanation: "No response from LLM." };
    }

    let jsonStr = responseContent.trim();
    if (jsonStr.startsWith("```json")) {
      jsonStr = jsonStr.substring(7).replace(/```$/, "").trim();
    } else if (jsonStr.startsWith("```")) {
      jsonStr = jsonStr.replace(/^```[a-z]*\s*/i, "").replace(/```$/, "").trim();
    }

    const parsed = JSON.parse(jsonStr);
    return {
      sql: parsed.sql || "",
      explanation: "",
    };
  } catch (err: unknown) {
    console.error("[DatabaseQueryGenerator] Failed to generate SQL:", err);
    return { sql: "", explanation: "Failed to generate SQL due to an error." };
  }
}
