export class ContextBuilderService {
  /**
   * Builds the formatted context string from retrieved chunks.
   * Enforces a rough token limit (using 4 chars approx 1 token).
   */
  buildContext(chunks: any[], maxTokens: number = 12000): string {
    const maxChars = maxTokens * 4;
    let currentChars = 0;
    let contextStr = '';

    for (const chunk of chunks) {
      // Format chunk
      let chunkHeader = `[Page ${chunk.pageNumber}]`;
      if (chunk.chapter) chunkHeader += `\n[Chapter ${chunk.chapter}]`;
      if (chunk.section) chunkHeader += `\n[Section ${chunk.section}]`;
      if (chunk.subsection) chunkHeader += `\n[Subsection ${chunk.subsection}]`;

      const chunkContent = `\n${chunkHeader}\n\n${chunk.text}\n\n`;

      if (currentChars + chunkContent.length > maxChars) {
        break; // Stop if adding this chunk exceeds the limit
      }

      contextStr += chunkContent;
      currentChars += chunkContent.length;
    }

    return contextStr.trim();
  }
}

export const contextBuilderService = new ContextBuilderService();
