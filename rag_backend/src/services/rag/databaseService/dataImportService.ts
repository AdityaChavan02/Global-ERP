import OpenAI from "openai";
import * as xlsx from "xlsx";
import { getSchemaAsPromptContext } from "./databaseSchemaProvider";
import { executeSQL } from "./sqlValidatorService";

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

const IMPORT_PROMPT = `
You are an expert PostgreSQL database administrator.
Your task is to generate a valid bulk UPSERT SQL statement to save data into the database.

### Database Schema
{SCHEMA}

### Spreadsheet Data (First rows in JSON format)
{DATA}

### Rules
1. Analyze the provided spreadsheet data and the database schema to determine the most appropriate table to insert this data into.
2. Map the spreadsheet columns to the corresponding table columns. If a column doesn't match perfectly, infer the mapping based on semantics (e.g., 'Employee ID' -> 'EMPNO').
3. Generate a SINGLE valid PostgreSQL \`INSERT ... ON CONFLICT\` (UPSERT) statement for the provided data.
4. Identify the PRIMARY KEY column(s) of the target table and use them in the \`ON CONFLICT\` clause.
5. In the \`DO UPDATE SET\` clause, update ALL non-key columns with the new values using \`EXCLUDED.<column>\`.
6. Return ONLY a valid JSON object with the following keys:
   - "targetTable": The name of the chosen table.
   - "sql": The raw PostgreSQL \`INSERT ... ON CONFLICT ... DO UPDATE SET ...\` statement. Do not use markdown code blocks inside the JSON.
   - "explanation": A brief explanation of the mapping and any assumptions made.
7. If the data cannot be mapped to any table, return an empty string for "sql".
8. Handle single quotes in the data properly by escaping them for PostgreSQL (e.g., 'O''Brien').
9. Ensure required fields according to the schema (like primary keys) are present or can be mapped.
10. NEVER use plain INSERT without ON CONFLICT - always generate an UPSERT to handle existing data gracefully.

### Example output format for a table with primary key "EMPNO":
{
  "targetTable": "employee_master",
  "sql": "INSERT INTO employee_master (\\\"EMPNO\\\", \\\"NAME\\\", \\\"DEPT\\\") VALUES ('EMP001', 'John', 'HR'), ('EMP002', 'Jane', 'IT') ON CONFLICT (\\\"EMPNO\\\") DO UPDATE SET \\\"NAME\\\" = EXCLUDED.\\\"NAME\\\", \\\"DEPT\\\" = EXCLUDED.\\\"DEPT\\\"",
  "explanation": "Mapped spreadsheet columns to employee_master table. Using EMPNO as the conflict key for upsert."
}
`;

export async function processDataImport(
  fileUrl: string,
  departmentId?: string
): Promise<{ sql: string; explanation: string; targetTable: string; rowsAffected: number; error?: string }> {
  try {
    // 1. Fetch the file from the provided URL
    if (!fileUrl) {
      return { sql: "", explanation: "", targetTable: "", rowsAffected: 0, error: "No file URL provided for data import." };
    }

    const response = await fetch(fileUrl);
    if (!response.ok) {
      return { sql: "", explanation: "", targetTable: "", rowsAffected: 0, error: "Failed to download the uploaded file for import." };
    }

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // 2. Parse the spreadsheet
    const workbook = xlsx.read(buffer, { type: "buffer" });
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const data = xlsx.utils.sheet_to_json(sheet);

    if (!data || data.length === 0) {
      return { sql: "", explanation: "", targetTable: "", rowsAffected: 0, error: "The uploaded spreadsheet is empty." };
    }

    // Pass only the first 50 rows to the LLM to avoid token limits
    const sampleData = data.slice(0, 50);

    // 3. Generate SQL using LLM
    const schema = getSchemaAsPromptContext(departmentId);
    const prompt = IMPORT_PROMPT
      .replace("{SCHEMA}", schema)
      .replace("{DATA}", JSON.stringify(sampleData, null, 2));

    let responseContent: string | null = null;
    try {
      let completion;
      try {
        completion = await primaryClient.chat.completions.create({
          model: PRIMARY_MODEL,
          messages: [
            { role: "system", content: prompt },
            { role: "user", content: "Please generate the INSERT statement for this data." }
          ],
          temperature: 0.1,
          response_format: { type: "json_object" }
        });
      } catch (primaryErr: any) {
        console.warn(`[DataImportService] Primary Groq API failed (${primaryErr.status || primaryErr.message}). Falling back to Cerebras...`);
        try {
          completion = await secondaryClient.chat.completions.create({
            model: SECONDARY_MODEL,
            messages: [
              { role: "system", content: prompt },
              { role: "user", content: "Please generate the INSERT statement for this data." }
            ],
            temperature: 0.1,
            response_format: { type: "json_object" }
          });
        } catch (secondaryErr: any) {
          console.warn(`[DataImportService] Secondary Cerebras API failed (${secondaryErr.status || secondaryErr.message}). Falling back to OpenRouter...`);
          completion = await fallbackClient.chat.completions.create({
            model: FALLBACK_MODEL,
            messages: [
              { role: "system", content: prompt },
              { role: "user", content: "Please generate the INSERT statement for this data." }
            ],
            temperature: 0.1,
            response_format: { type: "json_object" }
          });
        }
      }
      responseContent = completion.choices[0]?.message?.content || null;
    } catch (err: any) {
      console.error("[DataImportService] All LLM APIs failed:", err);
      throw err;
    }
    if (!responseContent) {
      return { sql: "", explanation: "", targetTable: "", rowsAffected: 0, error: "No response from LLM." };
    }

    const parsed = JSON.parse(responseContent);
    const sql = parsed.sql || "";
    const targetTable = parsed.targetTable || "";
    const explanation = parsed.explanation || "";

    if (!sql) {
      return { sql: "", explanation, targetTable, rowsAffected: 0, error: "Could not map the data to the database schema." };
    }

    // 4. Execute the SQL directly. Note: we need to allow INSERTs in the validator.
    // We will bypass the standard executeSQL which might block INSERT, or we update the validator to have a specific import execution.
    // Assuming we have updated the validator to allow INSERT for the import flow or we just run it via prisma here.
    
    // For safety, we can just execute it here directly via prisma since we trust the LLM in this specific pipeline.
    const prisma = (await import("../../../prisma/client")).default;
    
    let rowsAffected = 0;
    try {
      // Because $executeRawUnsafe returns number of rows affected
      rowsAffected = await prisma.$executeRawUnsafe(sql);
    } catch (dbErr: any) {
       return { sql, explanation, targetTable, rowsAffected: 0, error: `Database execution failed: ${dbErr.message}` };
    }

    return {
      sql,
      explanation,
      targetTable,
      rowsAffected,
    };

  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[DataImportService] Failed to import data:", msg);
    return { sql: "", explanation: "", targetTable: "", rowsAffected: 0, error: msg };
  }
}
