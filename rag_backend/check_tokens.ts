import fs from "fs";
import path from "path";

const logFile = path.join(process.cwd(), "logs", "token_usage.jsonl");

function checkTokens() {
  if (!fs.existsSync(logFile)) {
    console.log("No token usage logs found yet. Run a query first!");
    return;
  }

  const lines = fs.readFileSync(logFile, "utf-8").split("\n").filter(Boolean);
  if (lines.length === 0) {
    console.log("Token usage log is empty.");
    return;
  }

  let totalPromptTokens = 0;
  let totalCompletionTokens = 0;
  let totalTokens = 0;

  const latestEntry = JSON.parse(lines[lines.length - 1]);

  for (const line of lines) {
    try {
      const data = JSON.parse(line);
      totalPromptTokens += data.usage.prompt_tokens || 0;
      totalCompletionTokens += data.usage.completion_tokens || 0;
      totalTokens += data.usage.total_tokens || 0;
    } catch (e) {
      // ignore bad lines
    }
  }

  const MAX_CONTEXT_CHARS = parseInt(process.env.MAX_CONTEXT_CHARS || "40000", 10);
  const APPROX_MAX_TOKENS = Math.floor(MAX_CONTEXT_CHARS / 4); // roughly 4 chars per token

  console.log("==========================================");
  console.log("         TOKEN USAGE STATISTICS           ");
  console.log("==========================================");
  console.log(`Model Used (Last Query): ${latestEntry.model}`);
  console.log("");
  console.log("--- LATEST QUERY ---");
  console.log(`Prompt (Context) Tokens: ${latestEntry.usage.prompt_tokens || 0}`);
  console.log(`Generation Tokens:       ${latestEntry.usage.completion_tokens || 0}`);
  console.log(`Total Tokens:            ${latestEntry.usage.total_tokens || 0}`);
  console.log("");
  console.log("--- SESSION TOTALS ---");
  console.log(`Total Prompt Tokens:     ${totalPromptTokens}`);
  console.log(`Total Generation Tokens: ${totalCompletionTokens}`);
  console.log(`Total Session Tokens:    ${totalTokens}`);
  console.log("");
  console.log("--- CONTEXT WINDOW ---");
  console.log(`Configured MAX_CONTEXT_CHARS: ${MAX_CONTEXT_CHARS} (~${APPROX_MAX_TOKENS} tokens)`);
  console.log(`Context Utilized (Last):      ${((latestEntry.usage.prompt_tokens / APPROX_MAX_TOKENS) * 100).toFixed(1)}%`);
  console.log("==========================================");
}

checkTokens();
