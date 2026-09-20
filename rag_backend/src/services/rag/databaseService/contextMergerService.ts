import { VectorChunk } from "./vectorRetrievalService";

export interface DatabaseContext {
  sql: string;
  rows: any[];
  explanation: string;
}

export interface ImageMetadata {
  /** Unique ID for this image */
  id: string;
  /** The actual URL (R2, base64 data:image, etc.) */
  url: string;
  /** Where it came from: "database" or "document" */
  source_type: "database" | "document";
  /** The source file/table name */
  source_name: string;
  /** Rich description: what this image is about (for LLM matching) */
  description: string;
  /** Keywords extracted from surrounding text */
  keywords: string[];
  /** The entity name if from a DB record (e.g., "Rahul Sharma") */
  entity_name?: string;
  /** Page number if from a PDF */
  page?: number;
}

export interface MergedContext {
  formattedContext: string;
  sources: string[];
  dbRan: boolean;
  extractedImages: { field: string; url: string; entityName?: string }[];
  /** Rich image catalog for smart matching */
  imageCatalog: ImageMetadata[];
}

const MAX_CONTEXT_CHARS = parseInt(process.env.MAX_CONTEXT_CHARS || "15000", 10);

// Fields that contain image/photo URLs
const IMAGE_FIELDS = ["photodataurl", "photo", "image", "imageurl", "image_url", "photo_url", "photourl", "picture", "avatar", "file_url", "fileurl"];

/**
 * Extract keywords from text for image matching.
 * Returns lowercase keywords relevant to the image content.
 */
function extractKeywords(text: string): string[] {
  if (!text) return [];
  // Remove common stop words and extract meaningful terms
  const stopWords = new Set(["the", "a", "an", "is", "are", "was", "were", "in", "on", "at", "to", "for", "of", "and", "or", "but", "with", "from", "by", "this", "that", "it", "its", "has", "have", "had", "be", "been"]);
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(w => w.length > 2 && !stopWords.has(w))
    .slice(0, 20); // Limit to 20 keywords
}

function extractAndCleanImageFields(rows: any[]): {
  cleanedRows: any[];
  images: { field: string; url: string; entityName?: string }[];
  imageCatalog: ImageMetadata[];
} {
  const images: { field: string; url: string; entityName?: string }[] = [];
  const imageCatalog: ImageMetadata[] = [];
  
  const cleanedRows = rows.map((row, rowIdx) => {
    const cleanRow = { ...row };
    const entityName = row.name || row.companyName || row.vendorName || row.employeeName || "";
    
    // Build a description from the row's text fields for keyword matching
    const rowDescription = Object.entries(row)
      .filter(([_, v]) => typeof v === "string" && (v as string).length < 200)
      .map(([k, v]) => `${k}: ${v}`)
      .join(", ");
    
    for (const key of Object.keys(cleanRow)) {
      const keyLower = key.toLowerCase();
      
      if (IMAGE_FIELDS.includes(keyLower)) {
        const value = cleanRow[key];
        if (typeof value === "string" && value.length > 0) {
          if (value.startsWith("data:image") || value.startsWith("http")) {
            const imgId = `db_${rowIdx}_${key}`;
            images.push({ field: key, url: value, entityName });
            
            imageCatalog.push({
              id: imgId,
              url: value,
              source_type: "database",
              source_name: "Company Database",
              description: entityName
                ? `Profile photo of ${entityName}`
                : `Photo from database record`,
              keywords: extractKeywords(`${entityName} ${rowDescription}`),
              entity_name: entityName || undefined
            });
            
            cleanRow[key] = "[PHOTO_AVAILABLE]";
          }
        }
      }
    }
    
    return cleanRow;
  });

  return { cleanedRows, images, imageCatalog };
}

export function mergeContext(
  dbContext: DatabaseContext | null,
  vectorChunks: VectorChunk[],
  chatHistory: any[] = []
): MergedContext {
  let contextParts: string[] = [];
  const sources = new Set<string>();
  let extractedImages: { field: string; url: string; entityName?: string }[] = [];
  let imageCatalog: ImageMetadata[] = [];

  // 1. Chat History Memory Block
  if (chatHistory && chatHistory.length > 0) {
    let historyStr = "--- CHAT HISTORY (MEMORY) ---\n";
    for (const msg of chatHistory) {
      historyStr += `${msg.role.toUpperCase()}: ${msg.content}\n`;
    }
    historyStr += "-----------------------------\n";
    contextParts.push(historyStr);
  }

  // 2. Database Context
  if (dbContext) {
    const { cleanedRows, images, imageCatalog: dbImageCatalog } = extractAndCleanImageFields(dbContext.rows || []);
    extractedImages = images;
    imageCatalog.push(...dbImageCatalog);

    contextParts.push("--- DATABASE QUERY RESULTS ---");
    contextParts.push(`SQL Executed:\n${dbContext.sql}`);
    contextParts.push(`Rows Returned: ${cleanedRows.length}`);
    contextParts.push(`Explanation: ${dbContext.explanation}`);
    contextParts.push(`Data:\n${JSON.stringify(cleanedRows, null, 2)}`);
    if (images.length > 0) {
      contextParts.push(`\nNote: ${images.length} photo(s) found in the data. These will be displayed alongside the response.`);
    }
    contextParts.push("------------------------------\n");
  }

  // 3. Document Context
  if (vectorChunks.length > 0) {
    contextParts.push("--- DOCUMENT EXCERPTS ---");
    const seenImageUrls = new Set<string>();
    let docImgIdx = 0;

    for (const chunk of vectorChunks) {
      sources.add(chunk.source);
      
      let chunkStr = `[Source: ${chunk.source}] [Section: ${chunk.section_path}] [Score: ${chunk.score.toFixed(3)}]
${chunk.content}
`;

      // Extract image URLs from chunk images metadata
      if (chunk.images && Array.isArray(chunk.images) && chunk.images.length > 0) {
        for (const img of chunk.images) {
          if (img.url && typeof img.url === "string" && img.url.startsWith("http") && !seenImageUrls.has(img.url)) {
            seenImageUrls.add(img.url);
            
            // Build a rich description from the new metadata fields
            const altText = img.alt_text || "";
            const caption = img.caption || "";
            const surroundingText = img.surrounding_text || "";
            const nearbyHeadings: string[] = img.nearby_headings || [];
            const textBefore = img.text_before || "";
            const textAfter = img.text_after || "";

            // Combine alt_text with the actual Vision AI content (chunk.content) for rich description
            const description = `${altText ? altText + '. ' : ''}${chunk.content.trim()}`;
            
            // Build richer keywords from all available context
            const keywordSource = [
              altText, caption, textBefore, textAfter,
              nearbyHeadings.join(" "), chunk.content,
            ].join(" ");

            const imgId = `doc_${docImgIdx++}`;
            
            extractedImages.push({
              field: "document_image",
              url: img.url,
              entityName: (altText || caption || description).substring(0, 80)
            });
            
            imageCatalog.push({
              id: imgId,
              url: img.url,
              source_type: "document",
              source_name: chunk.source,
              description: description,
              keywords: extractKeywords(keywordSource),
              page: img.page || undefined,
            });
          }
        }
      }

      // Scan chunk text for embedded image URLs
      const imageUrlRegex = /https?:\/\/[^\s"'<>]+\.(?:png|jpg|jpeg|gif|webp|svg|bmp)/gi;
      const textUrls = [
        ...(chunk.content.match(imageUrlRegex) || [])
      ];
      
      for (const url of textUrls) {
        if (!seenImageUrls.has(url)) {
          seenImageUrls.add(url);
          const imgId = `doc_${docImgIdx++}`;
          const surroundingText = chunk.content.substring(0, 200);
          
          extractedImages.push({
            field: "document_image",
            url: url,
            entityName: `Image from ${chunk.source}`
          });
          
          imageCatalog.push({
            id: imgId,
            url: url,
            source_type: "document",
            source_name: chunk.source,
            description: surroundingText,
            keywords: extractKeywords(surroundingText),
          });
        }
      }

      contextParts.push(chunkStr);
    }
    contextParts.push("-------------------------\n");
  }

  // 4. Image Catalog Section (for LLM to do smart matching)
  if (imageCatalog.length > 0) {
    contextParts.push("--- AVAILABLE IMAGES ---");
    contextParts.push("Below are images found in the data. If an image's description or keywords are relevant to the user's query, include it in your response using: `![description](URL)`");
    contextParts.push("IMPORTANT: Use the EXACT URL provided below. Do NOT modify the URL or use a local path. Do NOT put any space or newline between the `]` and `(`.");
    contextParts.push("");
    for (const img of imageCatalog) {
      contextParts.push(`[IMAGE_ID: ${img.id}]`);
      contextParts.push(`  URL: ${img.url}`);
      contextParts.push(`  Source: ${img.source_name}`);
      contextParts.push(`  Alt Text: ${img.description}`);
      contextParts.push(`  Topic Keywords: ${img.keywords.join(", ")}`);
      if (img.entity_name) contextParts.push(`  Entity: ${img.entity_name}`);
      if (img.page) contextParts.push(`  Page: ${img.page}`);
      contextParts.push(`  Markdown: ![${img.description.substring(0, 60)}](${img.url})`);
      contextParts.push("");
    }
    contextParts.push("------------------------\n");
  }

  let formattedContext = contextParts.join("\n");

  // 5. Token Budget Trimming
  if (formattedContext.length > MAX_CONTEXT_CHARS) {
    console.warn(`[ContextMerger] Context size ${formattedContext.length} exceeds limit ${MAX_CONTEXT_CHARS}. Truncating.`);
    formattedContext = formattedContext.substring(0, MAX_CONTEXT_CHARS) + "\n...[TRUNCATED DUE TO CONTEXT LIMIT]";
  }

  console.log(`[ContextMerger] Image catalog: ${imageCatalog.length} images (DB: ${imageCatalog.filter(i => i.source_type === "database").length}, Doc: ${imageCatalog.filter(i => i.source_type === "document").length})`);

  return {
    formattedContext,
    sources: Array.from(sources),
    dbRan: !!dbContext,
    extractedImages,
    imageCatalog
  };
}
