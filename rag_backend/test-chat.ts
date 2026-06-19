import { config } from 'dotenv';
config(); // Load environment variables from .env file

import * as readline from 'readline';
import { retrievalService } from './src/services/rag/isCode/retrieval.service';
import axios from 'axios';

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY || '';
// Use a strong, fast instruction model for final generation
const GENERATION_MODEL = process.env.OPENROUTER_GENERATION_MODEL || 'meta-llama/llama-3.1-8b-instruct:free';

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

async function generateAnswer(query: string, chunks: any[]) {
  // Build context from chunks
  let context = chunks.map((c, i) => `--- Document Chunk ${i + 1} ---\nPage: ${c.pageNumber}\nSection: ${c.chapter || 'N/A'}\nContent:\n${c.text}\n`).join('\n');

  const prompt = `You are Global-ERP, an expert ERP Engineering Assistant. 
You are provided with the following context extracted from technical documents and engineering codes.
Answer the user's question using ONLY the provided context. If the answer is not in the context, politely state that you do not have enough information to answer.

CONTEXT:
${context}

USER QUESTION:
${query}

Answer in a clear, concise, and structured format. Cite the page numbers or sections where possible.`;

  try {
    const response = await axios.post(
      'https://openrouter.ai/api/v1/chat/completions',
      {
        model: GENERATION_MODEL,
        messages: [{ role: 'user', content: prompt }]
      },
      {
        headers: {
          'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'https://globalerp.erp',
          'X-Title': 'Global-ERP ERP'
        }
      }
    );

    return response.data.choices[0].message.content;
  } catch (error) {
    console.error("LLM Generation Failed:", error);
    return "Sorry, I encountered an error generating the response.";
  }
}

async function startChat() {
  console.log("=========================================");
  console.log("🤖 GLOBALERP IS-CODE RAG CHATBOT (CLI TESTER)");
  console.log("=========================================");
  console.log("Type 'exit' to quit.\n");

  const askQuestion = () => {
    rl.question('You: ', async (query) => {
      if (query.toLowerCase() === 'exit' || query.toLowerCase() === 'quit') {
        rl.close();
        return;
      }

      if (!query.trim()) {
        askQuestion();
        return;
      }

      console.log('\n[Retrieving context from Qdrant...]');
      try {
        const chunks = await retrievalService.retrieveRelevantChunks(query, 20);
        
        if (chunks.length === 0) {
          console.log("\nGlobal-ERP: I couldn't find any relevant information in the uploaded document.");
        } else {
          console.log(`\n--- RAW CHUNKS RETRIEVED FROM QDRANT ---`);
          chunks.forEach((c, i) => {
            console.log(`Chunk ${i + 1} (Page ${c.pageNumber}):\n${c.text.substring(0, 500)}...\n`);
          });
          console.log(`----------------------------------------`);
          
          console.log(`[Generating response...]`);
          const answer = await generateAnswer(query, chunks);
          console.log(`\nGlobal-ERP: ${answer}`);
        }
      } catch (err) {
        console.error("\nError during retrieval:", err);
      }

      console.log('\n-----------------------------------------');
      askQuestion();
    });
  };

  askQuestion();
}

startChat();


