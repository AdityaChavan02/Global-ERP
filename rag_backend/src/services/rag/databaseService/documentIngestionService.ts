import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
const pdfParse = require("pdf-parse");
import * as mammoth from "mammoth";
import * as xlsx from "xlsx";
import { generateEmbedding } from "./embeddingService";
import { QdrantClient } from "@qdrant/js-client-rest";
import { v4 as uuidv4 } from "uuid";
import { v2 as cloudinary } from "cloudinary";
import { registerUpload } from "./uploadRegistry";
import { extractPdfImages, ExtractedPdfImage } from "./pdfImageExtractor";
import { pcaService } from "./pcaService";

const qdrantUrl = process.env.QDRANT_URL || "http://localhost:6333";
const qdrantCollection = process.env.QDRANT_COLLECTION || "rag_documents_v3";
const qdrantApiKey = process.env.QDRANT_API_KEY || "";
const qdrant = new QdrantClient({ url: qdrantUrl, apiKey: qdrantApiKey });
const getVectorSize = () => pcaService.isEnabled() ? pcaService.getTargetDimensions() : pcaService.getOriginalDimensions();

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

export interface IngestionResult {
  success: boolean;
  documentId?: string;
  chunkCount?: number;
  imageCount?: number;
  message: string;
  cloudinaryUrl?: string;
}

export async function ingestDocument(
  fileBuffer: Buffer,
  originalName: string,
  mimeType: string,
  departmentId?: string
): Promise<IngestionResult> {
  try {
    const ingestId = uuidv4();
    const documentId = uuidv4();
    const isPdf = originalName.toLowerCase().endsWith(".pdf") || mimeType === "application/pdf";

    // ── Step 1: Upload original document to Cloudinary ─────────────
    let cloudinaryUrl = "";
    if (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY) {
      try {
        const b64 = fileBuffer.toString('base64');
        const dataURI = `data:${mimeType};base64,${b64}`;
        const publicId = `rag_uploads/${originalName}_${ingestId}`;
        const uploadRes = await cloudinary.uploader.upload(dataURI, {
          resource_type: "auto",
          public_id: publicId,
        });
        cloudinaryUrl = uploadRes.secure_url;
        console.log(`[DocumentIngestionService] Document uploaded to Cloudinary: ${cloudinaryUrl}`);
      } catch (err: any) {
        console.warn("[DocumentIngestionService] Cloudinary upload failed:", err.message);
      }
    }

    if (cloudinaryUrl) {
      registerUpload(originalName, cloudinaryUrl, departmentId);
    }

    // ── Step 2: Text Extraction ───────────────────────────────────
    let rawText = "";
    let totalPages = 0;
    let perPageTexts: string[] = [];
    
    if (isPdf) {
      const data = await pdfParse(fileBuffer, {
        // Get per-page text for image context
        pagerender: function(pageData: any) {
          return pageData.getTextContent().then((textContent: any) => {
            return textContent.items.map((item: any) => item.str).join(" ");
          });
        }
      });
      rawText = data.text;
      totalPages = data.numpages || 0;
      
      // Extract per-page text for image surrounding context
      // pdf-parse doesn't give per-page easily, so we split by page breaks
      const pageTexts = rawText.split(/\f/); // Form feed character splits pages
      perPageTexts = pageTexts.length > 1 ? pageTexts : [rawText];
      
    } else if (originalName.toLowerCase().endsWith(".docx")) {
      const result = await mammoth.extractRawText({ buffer: fileBuffer });
      rawText = result.value;
    } else if (originalName.toLowerCase().endsWith(".xlsx")) {
      const workbook = xlsx.read(fileBuffer, { type: "buffer" });
      const sheetName = workbook.SheetNames[0];
      const sheet = workbook.Sheets[sheetName];
      rawText = xlsx.utils.sheet_to_txt(sheet);
    } else {
      rawText = fileBuffer.toString("utf-8");
    }

    if (!rawText || rawText.trim() === "") {
      throw new Error("No readable text extracted from the document.");
    }

    // ── Step 3: Extract images from PDF ───────────────────────────
    let extractedImages: ExtractedPdfImage[] = [];
    if (isPdf) {
      try {
        extractedImages = await extractPdfImages(fileBuffer, originalName, perPageTexts);
        console.log(`[DocumentIngestionService] Extracted ${extractedImages.length} images from PDF`);
      } catch (imgErr: any) {
        console.warn("[DocumentIngestionService] PDF image extraction failed:", imgErr.message);
      }
    }

    // ── Step 4: Old version cleanup ───────────────────────────────
    // Commented out to allow appending multiple files even if they have the same name
    /*
    try {
      await qdrant.delete(qdrantCollection, {
        wait: true,
        filter: {
          must: [
            { key: "source", match: { value: originalName } }
          ]
        }
      });
    } catch (err: any) {
      console.warn("[DocumentIngestionService] Failed to clean up old vectors:", err.message);
    }
    */

    // ── Step 5: Chunking ──────────────────────────────────────────
    const splitter = new RecursiveCharacterTextSplitter({
      chunkSize: parseInt(process.env.CHUNK_SIZE || "1000", 10),
      chunkOverlap: parseInt(process.env.CHUNK_OVERLAP || "200", 10),
    });
    
    const chunks = await splitter.createDocuments([rawText]);

    if (chunks.length === 0) {
      throw new Error("Document yielded 0 chunks after splitting.");
    }

    // ── Step 5.5: Build page-to-text map for accurate chunk→page mapping ──
    // Instead of a rough linear formula, match each chunk's content against
    // per-page text to determine the actual page number.
    const pageTextMap: Map<number, string> = new Map();
    if (isPdf && perPageTexts.length > 1) {
      for (let p = 0; p < perPageTexts.length; p++) {
        pageTextMap.set(p + 1, perPageTexts[p]);
      }
    }

    function findChunkPage(chunkText: string, chunkIdx: number): number {
      if (pageTextMap.size === 0 || totalPages === 0) return 0;

      // Take a distinctive snippet from the chunk (first 120 chars, trimmed)
      const snippet = chunkText.substring(0, 120).trim();
      if (!snippet) {
        // Fallback to linear approximation
        return Math.min(Math.floor((chunkIdx / chunks.length) * totalPages) + 1, totalPages);
      }

      // Search each page for this snippet
      for (const [pageNum, pageText] of pageTextMap.entries()) {
        if (pageText.includes(snippet)) {
          return pageNum;
        }
      }

      // Fallback: linear approximation if no match found
      return Math.min(Math.floor((chunkIdx / chunks.length) * totalPages) + 1, totalPages);
    }

    // ── Step 6: Build vector points for TEXT chunks ────────────────
    const points: any[] = [];

    for (let i = 0; i < chunks.length; i++) {
      const chunkText = chunks[i].pageContent;
      const embedding = await generateEmbedding(chunkText);
      
      if (embedding.length !== getVectorSize()) {
        throw new Error(`Embedding dimension mismatch. Expected ${getVectorSize()}, got ${embedding.length}`);
      }

      const chunkId = uuidv4();
      
      // Find the actual page this chunk belongs to via content matching
      const chunkPage = findChunkPage(chunkText, i);
      
      // Link images to this chunk if they're from the same page
      const chunkImages = extractedImages
        .filter(img => img.pageNumber === chunkPage)
        .map(img => ({
          url: img.cloudinaryUrl,
          page: img.pageNumber,
          width: img.width,
          height: img.height,
          alt_text: img.altText || "",
          caption: img.captionText || "",
          text_before: (img.textBefore || "").substring(0, 200),
          text_after: (img.textAfter || "").substring(0, 200),
          nearby_headings: img.nearbyHeadings || [],
          surrounding_text: (img.captionText + " " + img.textBefore + " " + img.textAfter).substring(0, 200)
        }));

      points.push({
        id: chunkId,
        vector: embedding,
        payload: {
          text: chunkText,
          source: originalName,
          document_id: documentId,
          department_id: departmentId || null,
          chunk_index: i,
          chunk_id: chunkId,
          ingest_id: ingestId,
          section_path: `doc_start/chunk_${i}`,
          content_types: ["text"],
          cloudinary_url: cloudinaryUrl || null,
          images: chunkImages.length > 0 ? chunkImages : null,
          page_number: chunkPage || null,
        }
      });
    }

    // ── Step 7: Build SEPARATE vector points for each IMAGE ───────
    // Each image gets its own vector entry with its metadata as the embedded text.
    // This way, when a user asks about something, the vector search can match
    // against the image's description/context and return the Cloudinary URL.
    for (const img of extractedImages) {
      // Build a rich text description of the image for embedding
      // Priority: alt_text (human-readable) > caption > surrounding text
      const imageDescription = [
        `[IMAGE from ${originalName}, Page ${img.pageNumber}]`,
        img.altText ? `Description: ${img.altText}` : "",
        img.captionText ? `Caption: ${img.captionText}` : "",
        `Dimensions: ${img.width}x${img.height} pixels`,
        `Cloudinary URL: ${img.cloudinaryUrl}`,
        ``,
        img.nearbyHeadings.length > 0 ? `Section headings: ${img.nearbyHeadings.join(", ")}` : "",
        img.textBefore ? `Text before image: ${img.textBefore}` : "",
        img.textAfter ? `Text after image: ${img.textAfter}` : "",
        img.contextKeywords.length > 0 ? `Keywords: ${img.contextKeywords.join(", ")}` : "",
      ].filter(Boolean).join("\n");
      
      try {
        const embedding = await generateEmbedding(imageDescription);
        
        if (embedding.length !== getVectorSize()) {
          console.warn(`[DocumentIngestionService] Skipping image point — embedding size mismatch (expected ${getVectorSize()}, got ${embedding.length})`);
          continue;
        }

        const imageChunkId = uuidv4();

        points.push({
          id: imageChunkId,
          vector: embedding,
          payload: {
            text: imageDescription,
            source: originalName,
            document_id: documentId,
            department_id: departmentId || null,
            chunk_index: -1, // -1 indicates this is an image entry, not a text chunk
            chunk_id: imageChunkId,
            ingest_id: ingestId,
            section_path: `image/page_${img.pageNumber}_obj_${img.objectNumber}`,
            content_types: ["image"],
            cloudinary_url: img.cloudinaryUrl,
            images: [{
              url: img.cloudinaryUrl,
              page: img.pageNumber,
              width: img.width,
              height: img.height,
              format: img.format,
              color_space: img.colorSpace,
              object_number: img.objectNumber,
              size_bytes: img.sizeBytes,
              alt_text: img.altText || "",
              caption: img.captionText || "",
              text_before: (img.textBefore || "").substring(0, 200),
              text_after: (img.textAfter || "").substring(0, 200),
              nearby_headings: img.nearbyHeadings || [],
              surrounding_text: (img.captionText + " " + img.textBefore + " " + img.textAfter).substring(0, 200)
            }],
            page_number: img.pageNumber,
            is_image_entry: true,
          }
        });
      } catch (embErr: any) {
        console.warn(`[DocumentIngestionService] Failed to embed image metadata:`, embErr.message);
      }
    }

    console.log(`[DocumentIngestionService] Total points to upsert: ${points.length} (${chunks.length} text + ${extractedImages.length} images)`);

    // ── Step 8: Batch upsert into Qdrant ──────────────────────────
    const batchSize = 50;
    for (let i = 0; i < points.length; i += batchSize) {
      const batch = points.slice(i, i + batchSize);
      await qdrant.upsert(qdrantCollection, {
        wait: true,
        points: batch
      });
    }

    // ── Step 9: Post-index validation ─────────────────────────────
    let storedCount = 0;
    try {
      const countRes = await qdrant.count(qdrantCollection, {
        exact: true,
        filter: {
          must: [
            { key: "ingest_id", match: { value: ingestId } }
          ]
        }
      });
      storedCount = countRes.count;
      const expectedCount = chunks.length + extractedImages.length;
      if (storedCount !== expectedCount) {
        console.warn(`[DocumentIngestionService] Warning: Count mismatch. Expected ${expectedCount}, got ${storedCount}`);
      }
    } catch (e) {
      console.warn("[DocumentIngestionService] Could not perform post-index validation.");
    }

    return {
      success: true,
      documentId,
      chunkCount: chunks.length,
      imageCount: extractedImages.length,
      message: `Document successfully ingested. ${chunks.length} text chunks + ${extractedImages.length} images stored.`,
      cloudinaryUrl
    };

  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[DocumentIngestionService] Failed to ingest document natively:", msg);
    return {
      success: false,
      message: `Document ingestion failed: ${msg}`,
    };
  }
}
