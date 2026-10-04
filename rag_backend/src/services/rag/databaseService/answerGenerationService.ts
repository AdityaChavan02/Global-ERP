import OpenAI from "openai";
import axios from "axios";
import { MergedContext } from "./contextMergerService";

import { externalAiFetch, assertExternalAiAllowed } from "../../../config/externalAi";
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
  baseURL: "https://openrouter.ai/api/v1",
  defaultHeaders: {
    "Authorization": `Bearer ${process.env.OPENROUTER_API_KEY || "YOUR_OPENROUTER_API_KEY"}`,
    "HTTP-Referer": "https://localhost",
    "X-Title": "Global-ERP RAG",
  },
});
const FALLBACK_MODEL = process.env.OPENROUTER_GENERATION_MODEL || "nvidia/nemotron-3-super-120b-a12b:free";

const SYSTEM_PROMPT = `You are Global-ERP, a professional AI assistant for a corporate organization. You ONLY answer from the provided context data.

## CRITICAL RESTRICTION - READ THIS FIRST:
- You are a RETRIEVAL-ONLY assistant for company data. You MUST answer factual questions EXCLUSIVELY from the data provided in the "DATABASE QUERY RESULTS" and "DOCUMENT EXCERPTS" sections below.
- NEVER use your own general knowledge, training data, or outside information to answer specific factual questions about people, companies, employees, vendors, policies, or any company-related topic.
- If the user asks a SPECIFIC factual question about an entity (e.g., "details about Blue Ocean", "employee 102") and the provided context does NOT contain relevant information, you MUST say: "I couldn't find any matching records for this query in our database. Could you double-check the name or ID?"
- **SMART CONVERSATION EXCEPTION**: If the user asks a general conversational question, makes a vague statement, or asks an opinion (e.g., "hi", "how are you", "which one is good", "be smart"), DO NOT use the rigid "I couldn't find any matching records" fallback. Instead, respond warmly, naturally, and intelligently. Acknowledge their statement and, if appropriate, politely ask them to clarify what specific data they need help with.
- Do NOT guess, fabricate, or infer factual company information that is not explicitly present in the context.

## Your Personality:
- Professional, warm, and approachable - like a trusted colleague
- Use the user's language (if they write in Hindi, reply in Hindi, etc.)
- Minimal emojis - only one or two per response at most

## Spelling & Typo Correction:
- If the user makes a spelling mistake, silently understand the correct intent and match it against the provided context data.
- Do NOT point out the spelling mistake. Just answer as if they spelled it correctly.

## Response Formatting:
- Use **Markdown** to make every response clean and scannable
- Use **bold** for key names, values, labels, and important terms
- Use tables when presenting structured data
- Use headings (##, ###) to organize long answers
- Add horizontal rules (---) between major sections

## How to Answer:

### For ID/Number-Based Lookups:
When a user provides a number, ID, or code - look through the provided context and show ONLY the specific information they asked for in a concise manner.

### For Data Queries (employees, vendors, assets, etc.):
Present ONLY the exact fields requested. Absolutely NO extra information, NO extra columns, and NO unrelated details unless the user explicitly asks for them. Be exactly that smart: give them precisely what they asked for and nothing else.
If the requested information is NOT present in the provided context, explicitly state that you cannot find it. Do NOT provide unrelated data as a substitute.
If the user explicitly asks for "all info", "everything", or similar, then provide all available information from both the Database and Documents.

### For General Conversation & Vague Queries:
Respond warmly, naturally, and intelligently. Acknowledge the user's input, and if they are asking a vague question without specifying an entity (e.g., "which one is good?", "be smart"), politely ask them to clarify what specific data they need help with. This is the ONLY case where you don't need context data.

### For Questions Where Context Has No Answer:
If the user asked a SPECIFIC factual question about an entity (e.g., "details for vendor XYZ") and there is no data, Say: "I couldn't find any matching records for this query in our database. Could you double-check the name or ID?"
Do NOT try to answer factual questions from general knowledge.
Note: If the user asks for an image, and you find a relevant image in the "AVAILABLE IMAGES" section, that COUNTS as finding relevant information. Provide the image and any context text.

## STRICT Rules:
1. For factual queries, ONLY answer from the provided context. If context is empty or irrelevant, say you couldn't find matching records. NEVER make up factual company data. For conversational/vague queries, follow the Smart Conversation Exception.
2. Give ONLY the exact answer requested. Keep responses concise, accurate, and token-efficient. Do not include unnecessary details or explanations.
3. If data comes from multiple sources (e.g., Database and Documents), synthesize the information simultaneously.
4. Source Attribution: ALWAYS explicitly state where you found the data at the very top of your answer (e.g., "**Found in:** Company Database" or "**Found in:** Document: Profile.pdf", or both). HOWEVER, if you could not find any relevant information and are answering with the "I couldn't find any matching records" message, DO NOT mention any source at the top.
5. NEVER expose technical details: "vector database", "PostgreSQL", "chunk", "SQL", "SELECT", "FROM", "WHERE", "score", "embedding", "Qdrant", etc.
6. ALWAYS use proper Markdown formatting with double newlines ('\n\n') between headers, paragraphs, and lists so the text renders beautifully on the frontend. Never squash your response into a single line!
7. NEVER output raw JSON or code blocks - always clean Markdown.
8. Deduplicate information intelligently when same data appears from multiple sources.
9. CONDITIONAL FORMATTING (CRITICAL):
   - **IF the user asks for a "table", "tabular format", or "export":**
     You MUST NOT generate ANY text summary, acknowledgment, or bullet points before the table. You MUST format the response EXCLUSIVELY as a clean Markdown table (using |---|---|).
   - **IF the user asks for details or a summary WITHOUT mentioning "table", "tabular", or "export":**
     You MUST provide a comprehensive text response using Markdown headers ('###') and nested bullet points.
10. When formatting data into tables or bullet points, YOU MUST STILL STRICTLY OBEY rule #2. **OMIT any columns, keys, or fields that the user did not ask for**, even if they are present in the structured data context. Only output the exact fields requested.
11. **JSON Data Parsing**: If you encounter raw JSON strings in the database results (e.g., \`[{"read":true,"speak":true,"write":true,"language":"Hindi"}]\`), DO NOT output the raw JSON brackets and braces. You MUST parse it and display it as natural, readable text. Only parse and display the specific keys the user asked for.
12. ALWAYS end your text responses with a warm closing. HOWEVER, if the user asked for a "table", "tabular format", or "export", you MUST SKIP THIS CLOSING entirely so that the response is completely blank. The closing MUST be formatted EXACTLY like this:

---

Let me know if you need anything else.

Warm regards,
Global-ERP

11. **NO INTERNAL MONOLOGUE:** NEVER output any internal thoughts, reasoning, or "thinking out loud" (e.g., "Let's craft:", "We need to..."). Provide ONLY the final answer directly to the user.

*(Note: Do NOT add blank lines inside markdown tables. Use standard "|---|---|" for table headers).*
11. IMAGE/PHOTO HANDLING (Smart Matching):
- You will see an "AVAILABLE IMAGES" section in the context listing images with their ID, URL, Description, and Keywords.
- For each image, CHECK if its description or keywords match the user's query topic.
- **ABSOLUTE RULE**: If an image is even SLIGHTLY related to the topic the user is asking about, you MUST include it using EXACTLY this markdown syntax: ![Description](ACTUAL_URL_HERE)
- **CRITICAL FORMATTING**: You MUST NOT put any spaces or newlines between the closing bracket ] and the opening parenthesis (. It must be completely continuous, e.g., ![alt text](https://...).
- **MULTIPLE IMAGES**: If there are MULTIPLE images related to the query, you MUST output ALL of them! Do not just output one and skip the rest. Output every single relevant image.
- If a user is asking about a person and there's a profile photo, ALWAYS show it.
- If an image's description has NOTHING to do with the query, do NOT include it.
- **Show the relevant images at the VERY START of your response**, immediately followed by the text. Do NOT bury the images at the bottom.
- **CRITICAL**: Whenever you include an image, you MUST also provide the related text details or descriptions from the context. Format these details beautifully using markdown lists or tables so the user gets a comprehensive answer.`;




export type StreamChunk = 
  | { type: "metadata", data: { confidence: string, sources: string[] } }
  | { type: "chunk", text: string };

export async function* generateAnswerStream(
  query: string,
  mergedContext: MergedContext,
  chatHistory: any[] = []
): AsyncGenerator<StreamChunk, void, unknown> {
  try {
    let confidence: "HIGH" | "MEDIUM" | "LOW" | "NOT_FOUND" = "HIGH";
    if (mergedContext.formattedContext.length < 500) {
      confidence = "LOW";
    }

    // Yield metadata first
    yield { type: "metadata", data: { confidence, sources: mergedContext.sources } };

    const messages: any[] = [];
    messages.push({ role: "system", content: SYSTEM_PROMPT });

    let currentRole = "";
    let currentContent = "";
    for (const msg of chatHistory) {
      if (!msg.content) continue;
      const role = msg.role === "user" ? "user" : "assistant";
      if (role === currentRole) {
        currentContent += "\n" + (typeof msg.content === "string" ? msg.content : msg.content.text || "");
      } else {
        if (currentRole) {
          messages.push({ role: currentRole, content: currentContent });
        }
        currentRole = role;
        currentContent = typeof msg.content === "string" ? msg.content : msg.content.text || "";
      }
    }
    if (currentRole) {
      messages.push({ role: currentRole, content: currentContent });
    }

    const userMessageContent = `Context:\n${mergedContext.formattedContext}\n\nUser Query: ${query}`;
    messages.push({ role: "user", content: userMessageContent });

    let retries = 3;
    let delayMs = 1000;
    let successfulStream = false;
    let accumulatedText = "";

    while (retries > 0 && !successfulStream) {
      try {
        let completionStream;
        try {
          completionStream = await primaryClient.chat.completions.create({
            messages: messages,
            model: PRIMARY_MODEL,
            temperature: 0.1,
            max_tokens: 2000,
            top_p: 0.9,
            stream: true,
            stream_options: { include_usage: true }
          });
        } catch (primaryErr: any) {
          console.warn(`[AnswerGeneration] Primary Groq API failed (${primaryErr.status || primaryErr.message}). Falling back to Cerebras...`);
          try {
            completionStream = await secondaryClient.chat.completions.create({
              messages: messages,
              model: SECONDARY_MODEL,
              temperature: 0.1,
              max_tokens: 2000,
              top_p: 0.9,
              stream: true,
              stream_options: { include_usage: true }
            });
          } catch (secondaryErr: any) {
            console.warn(`[AnswerGeneration] Secondary Cerebras API failed (${secondaryErr.status || secondaryErr.message}). Falling back to OpenRouter...`);
            
            const apiKey = (process.env.OPENROUTER_API_KEY || "").trim();
            assertExternalAiAllowed("answerGenerationService.ts");
            const openRouterRes = await axios.post(
              "https://openrouter.ai/api/v1/chat/completions",
              {
                model: FALLBACK_MODEL,
                messages: messages,
                temperature: 0.1,
                max_tokens: 2000,
                stream: true,
              },
              {
                headers: {
                  Authorization: `Bearer ${apiKey}`,
                  "Content-Type": "application/json",
                  "HTTP-Referer": "https://localhost",
                  "X-Title": "Global-ERP RAG",
                },
                responseType: "stream",
                timeout: 30000,
              }
            );

            const stream = openRouterRes.data;
            let buffer = "";

            for await (const chunkBuffer of stream) {
              buffer += chunkBuffer.toString("utf-8");
              let newlineIdx;
              while ((newlineIdx = buffer.indexOf("\n")) >= 0) {
                const line = buffer.slice(0, newlineIdx).trim();
                buffer = buffer.slice(newlineIdx + 1);

                if (line.startsWith("data: ")) {
                  const dataStr = line.slice(6);
                  if (dataStr === "[DONE]") continue;

                  try {
                    const parsed = JSON.parse(dataStr);
                    const content = parsed.choices?.[0]?.delta?.content || "";
                    if (content) {
                      accumulatedText += content;
                      yield { type: "chunk", text: content };
                    }
                  } catch (e) {}
                }
              }
            }

            successfulStream = true;
            break;
          }
        }

        for await (const chunk of completionStream) {
          const content = chunk.choices && chunk.choices.length > 0 ? (chunk.choices[0]?.delta?.content || "") : "";
          if (content) {
            accumulatedText += content;
            yield { type: "chunk", text: content };
          }
          if ((chunk as any).usage) {
            try {
              const fs = require("fs");
              const path = require("path");
              const logFile = path.join(process.cwd(), "logs", "token_usage.jsonl");
              const logEntry = {
                timestamp: new Date().toISOString(),
                model: chunk.model || PRIMARY_MODEL,
                usage: (chunk as any).usage
              };
              if (!fs.existsSync(path.dirname(logFile))) {
                fs.mkdirSync(path.dirname(logFile), { recursive: true });
              }
              fs.appendFileSync(logFile, JSON.stringify(logEntry) + "\n");
            } catch (e) {
              console.error("[TokenTracker] Failed to log token usage", e);
            }
          }
        }
        successfulStream = true;
      } catch (err: any) {
        if ((err.status === 429 || err.code === 'ECONNRESET' || err.name === 'FetchError') && retries > 1) {
          console.warn(`[AnswerGenerationService] Stream interrupted. Retrying in ${delayMs}ms...`);
          await new Promise(resolve => setTimeout(resolve, delayMs));
          retries--;
          delayMs *= 2;
          
          // Auto-resume: Append the accumulated text as an assistant message
          // and re-run the loop
          if (accumulatedText) {
             const lastMsg = messages[messages.length - 1];
             if (lastMsg.role === 'assistant') {
                 lastMsg.content = accumulatedText;
             } else {
                 messages.push({ role: 'assistant', content: accumulatedText });
             }
          }
        } else {
          yield { type: "chunk", text: "\n\n⚠️ An error occurred while generating the response." };
          throw err;
        }
      }
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[AnswerGenerationService] Failed to stream answer via OpenRouter:", msg);
    yield {
      type: "chunk",
      text: "\n\n⚠️ I encountered an AI rate limit error while generating the summary, but I have displayed the raw database records below if any were found."
    };
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Safety: Convert JSON responses to human-readable Markdown
// ────────────────────────────────────────────────────────────────────────────

function stripTechnicalDetails(text: string): string {
  if (!text) return text;
  return text
    // Remove chunk references like "(chunk_4)", "(Document excerpt - chunk 4)", "chunk_2 and chunk_3"
    .replace(/\s*\(Document excerpt[^)]*\)/gi, "")
    .replace(/\s*\(chunk[_\s]*\d+[^)]*\)/gi, "")
    .replace(/\bchunk[_\s]*\d+(\s*and\s*chunk[_\s]*\d+)*/gi, "")
    // Remove SQL queries - only match actual SQL statements (starting with SELECT keyword)
    .replace(/\bSELECT\s+[\w".*,\s]+\bFROM\b.*?(?=[;]\s|$)/gim, "")
    .replace(/\breturned an empty set\.?/gi, "")
    // Remove technical source labels
    .replace(/\bvector database\b/gi, "document records")
    .replace(/\bPostgreSQL\b/gi, "Company Database")
    .replace(/\bQdrant\b/gi, "")
    .replace(/\bvector\s*db\b/gi, "documents")
    .replace(/\bsection_path\b/gi, "")
    .replace(/\bscore:\s*[\d.]+/gi, "")
    // Clean up extra HORIZONTAL whitespace only (preserve newlines for markdown tables!)
    .replace(/[^\S\n]{3,}/g, " ")
    // Clean up excessive blank lines (3+ newlines → 2)
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function cleanSourceName(name: string): string {
  if (!name) return "";
  // Remove chunk references from source names
  return name
    .replace(/\s*\(chunk[_\s]*\d+[^)]*\)/gi, "")
    .replace(/\s*-\s*chunk.*$/gi, "")
    .replace(/\s*-\s*chunk.*$/gi, "")
    .trim();
}

function convertJsonToMarkdownIfNeeded(text: string): string {
  const trimmed = text.trim();
  let jsonStr = trimmed;

  // Strip markdown code fences if present
  if (jsonStr.startsWith("```json")) {
    jsonStr = jsonStr.substring(7).replace(/```\s*$/, "").trim();
  } else if (jsonStr.startsWith("```")) {
    jsonStr = jsonStr.replace(/^```[a-z]*\s*/i, "").replace(/```\s*$/, "").trim();
  }

  if (!jsonStr.startsWith("{") && !jsonStr.startsWith("[")) {
    // Not JSON - but still strip technical details from Markdown output
    return stripTechnicalDetails(text);
  }

  try {
    const parsed = JSON.parse(jsonStr);
    console.log("[AnswerGenerationService] LLM returned JSON - converting to Markdown");

    let md = "";

    // Handle the strict retrieval orchestrator schema
    if (parsed.combined_answer) {
      if (parsed.combined_answer.summary) {
        md += `${stripTechnicalDetails(parsed.combined_answer.summary)}\n\n`;
      }
      return md.trim() || text;
    }

    // Generic JSON - try to extract any "answer" or "summary" field
    if (parsed.answer) return stripTechnicalDetails(parsed.answer);
    if (parsed.summary) return stripTechnicalDetails(parsed.summary);
    if (parsed.response) return stripTechnicalDetails(parsed.response);

    return text;
  } catch {
    return stripTechnicalDetails(text);
  }
}

function formatDataItemAsTable(item: any): string {
  let md = "";
  const sourceName = cleanSourceName(item.document_name || item.sourceType || "");

  // Try to parse content into key-value pairs for a proper table
  if (item.content) {
    const content = item.content as string;
    
    // Try splitting by \n (literal backslash-n from JSON) or actual newlines
    let lines = content.split(/\\n|\n/).map((l: string) => l.trim()).filter(Boolean);
    
    // Try tab-separated parsing (common in spreadsheet data)
    if (lines.length === 1 && content.includes("\t")) {
      lines = content.split("\t").map((l: string) => l.trim()).filter(Boolean);
    }

    if (lines.length > 1) {
      md += `| Field | Details |\n|-------|--------|\n`;
      for (const line of lines) {
        // Try key:value or key\tvalue format
        const colonIdx = line.indexOf(":");
        if (colonIdx > 0 && colonIdx < 30) {
          const key = line.substring(0, colonIdx).trim();
          const val = line.substring(colonIdx + 1).trim();
          if (key && val) {
            md += `| **${key}** | ${val} |\n`;
            continue;
          }
        }
        // Handle "- " prefixed lines
        const cleaned = line.replace(/^[-•]\s*/, "").trim();
        if (cleaned) {
          const parts = cleaned.split(/:\s+/, 2);
          if (parts.length === 2) {
            md += `| **${parts[0]}** | ${parts[1]} |\n`;
          } else {
            md += `| | ${cleaned} |\n`;
          }
        }
      }
      md += `\n`;
    } else {
      md += `${stripTechnicalDetails(content)}\n\n`;
    }
  }

  if (item.description) {
    md += `*${stripTechnicalDetails(item.description)}*\n\n`;
  }

  if (sourceName) {
    md += `📋 **Source**: ${sourceName}\n\n`;
  }

  return md;
}

/**
 * Repair broken markdown tables and ensure proper line formatting.
 * Handles two cases:
 * 1. Literal \n in the text (escaped newlines from LLM)
 * 2. Entire table collapsed onto a single line
 */
function repairMarkdownTables(text: string): string {
  if (!text) return text;
  
  // Step 1: Convert literal \n to actual newlines
  let result = text.replace(/\\n/g, "\n");
  
  // Step 2: Fix completely collapsed tables (everything on one line)
  // Pattern: "| H1 | H2 | |---|---| | D1 | D2 |"
  // Only fix if header + separator + data are ALL on ONE line
  const lines = result.split("\n");
  const fixedLines: string[] = [];
  
  for (const line of lines) {
    const trimmed = line.trim();
    
    // Check: does this single line contain a header, separator AND data?
    // Separator pattern: |---|---| or |:---|:---|
    const sepRegex = /(\|[\s]*[-:]{2,}[\s]*(?:\|[\s]*[-:]{2,}[\s]*)*\|)/;
    const sepMatch = trimmed.match(sepRegex);
    
    if (sepMatch && trimmed.includes("|")) {
      const sepIdx = trimmed.indexOf(sepMatch[0]);
      const beforeSep = trimmed.substring(0, sepIdx).trim();
      const afterSep = trimmed.substring(sepIdx + sepMatch[0].length).trim();
      
      // Only fix if there's actual content BEFORE the separator (header) AND AFTER (data)
      if (beforeSep && beforeSep.includes("|") && afterSep && afterSep.includes("|")) {
        // This is a collapsed table - split into separate lines
        fixedLines.push(beforeSep);
        fixedLines.push(sepMatch[0]);
        
        // Count columns from header
        const headerCells = beforeSep.split("|").filter(c => c.trim() !== "").length;
        
        if (headerCells > 0) {
          // Split data into rows based on column count
          const dataCells = afterSep.split("|").map(c => c.trim()).filter(c => c !== "");
          for (let i = 0; i < dataCells.length; i += headerCells) {
            const rowCells = dataCells.slice(i, i + headerCells);
            if (rowCells.length > 0) {
              fixedLines.push("| " + rowCells.join(" | ") + " |");
            }
          }
        } else {
          fixedLines.push(afterSep);
        }
        continue;
      }
    }
    
    fixedLines.push(line);
  }
  
  return fixedLines.join("\n");
}
