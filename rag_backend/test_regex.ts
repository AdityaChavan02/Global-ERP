function stripTechnicalDetails(text: string): string {
  if (!text) return text;
  return text
    // Remove chunk references like "(chunk_4)", "(Document excerpt – chunk 4)", "chunk_2 and chunk_3"
    .replace(/\s*\(Document excerpt[^)]*\)/gi, "")
    .replace(/\s*\(chunk[_\s]*\d+[^)]*\)/gi, "")
    .replace(/\bchunk[_\s]*\d+(\s*and\s*chunk[_\s]*\d+)*/gi, "")
    // Remove SQL queries — only match actual SQL statements (starting with SELECT keyword)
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

console.log(stripTechnicalDetails("|---|---|---|---|"));
