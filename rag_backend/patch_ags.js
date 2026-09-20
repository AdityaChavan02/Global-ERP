const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'src/services/rag/databaseService/answerGenerationService.ts');
let content = fs.readFileSync(filePath, 'utf8');

const generateAnswerRegex = /export async function generateAnswer\([\s\S]*?^}\n/m;
const match = content.match(generateAnswerRegex);
if (!match) {
    console.error('Could not find generateAnswer');
    process.exit(1);
}

const generateAnswerStream = `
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

    const messages = [];
    messages.push({ role: "system", content: SYSTEM_PROMPT });

    let currentRole = "";
    let currentContent = "";
    for (const msg of chatHistory) {
      if (!msg.content) continue;
      const role = msg.role === "user" ? "user" : "assistant";
      if (role === currentRole) {
        currentContent += "\\n" + (typeof msg.content === "string" ? msg.content : msg.content.text || "");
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

    const userMessageContent = \`Context:\\n\${mergedContext.formattedContext}\\n\\nUser Query: \${query}\`;
    messages.push({ role: "user", content: userMessageContent });

    // Inject images BEFORE streaming text
    if (mergedContext.extractedImages && mergedContext.extractedImages.length > 0) {
      const queryLower = query.toLowerCase();
      const queryWords = queryLower.split(/\\s+/).filter(w => w.length > 2);
      const dbPhotos = mergedContext.extractedImages.filter(img => img.field !== "document_image");
      const docImages = mergedContext.extractedImages.filter(img => img.field === "document_image");
      let imageBlock = "";

      for (const img of dbPhotos) {
        const label = img.entityName ? \`Image — \${img.entityName}\` : "Image";
        imageBlock += \`![[\${label}]](\${img.url})\\n\\n\`;
      }

      if (mergedContext.imageCatalog && mergedContext.imageCatalog.length > 0) {
        for (const catalogImg of mergedContext.imageCatalog) {
          if (catalogImg.source_type !== "document") continue;
          const imgKeywords = catalogImg.keywords || [];
          const imgDesc = (catalogImg.description || "").toLowerCase();
          const matchCount = queryWords.filter(qw =>
            imgKeywords.some(kw => kw.includes(qw) || qw.includes(kw)) || imgDesc.includes(qw)
          ).length;

          if (matchCount > 0) {
            const label = catalogImg.description
              ? catalogImg.description.substring(0, 60)
              : \`Document image from \${catalogImg.source_name}\`;
            imageBlock += \`![[\${label}]](\${catalogImg.url})\\n\\n\`;
          }
        }
      }

      if (imageBlock) {
        yield { type: "chunk", text: imageBlock + "\\n" };
      }
    }

    let retries = 3;
    let delayMs = 1000;
    let successfulStream = false;
    let accumulatedText = "";

    while (retries > 0 && !successfulStream) {
      try {
        const completionStream = await openai.chat.completions.create({
          messages: messages,
          model: CHAT_MODEL,
          temperature: 0.1,
          max_tokens: 800,
          top_p: 0.9,
          stream: true,
        });

        for await (const chunk of completionStream) {
          const content = chunk.choices[0]?.delta?.content || "";
          if (content) {
            accumulatedText += content;
            yield { type: "chunk", text: content };
          }
        }
        successfulStream = true;
      } catch (err: any) {
        if ((err.status === 429 || err.code === 'ECONNRESET' || err.name === 'FetchError') && retries > 1) {
          console.warn(\`[AnswerGenerationService] Stream interrupted. Retrying in \${delayMs}ms...\`);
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
          yield { type: "chunk", text: "\\n\\n⚠️ An error occurred while generating the response." };
          throw err;
        }
      }
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[AnswerGenerationService] Failed to stream answer via OpenRouter:", msg);
    yield {
      type: "chunk",
      text: "\\n\\n⚠️ I encountered an AI rate limit error while generating the summary, but I have displayed the raw database records below if any were found."
    };
  }
}
`;

content = content.replace(match[0], generateAnswerStream);
fs.writeFileSync(filePath, content);
console.log('patched answerGenerationService.ts');
