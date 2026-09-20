import * as path from "path";

/**
 * Comprehensive metadata for an extracted PDF image.
 */
export interface ExtractedPdfImage {
  // ── Identity ──
  cloudinaryUrl: string;
  imageHash: string;
  objectNumber: number;

  // ── Location ──
  pageNumber: number;
  totalPages: number;

  // ── Dimensions ──
  width: number;
  height: number;
  bbox: number[] | null;

  // ── Technical ──
  colorSpace: string;
  format: string;
  sizeBytes: number;

  // ── Context ──
  pageText: string;
  textBefore: string;
  textAfter: string;
  captionText: string;
  nearbyHeadings: string[];
  contextKeywords: string[];
  altText: string;

  // ── Document ──
  sourceDocument: string;
}

/**
 * PDF image extraction is disabled (Cloudinary removed).
 * Returns an empty array - no images are extracted from chat uploads.
 */
export async function extractPdfImages(
  pdfBuffer: Buffer,
  sourceName: string,
  pageTexts: string[]
): Promise<ExtractedPdfImage[]> {
  console.log(`[PdfImageExtractor] Image extraction disabled (no Cloudinary). Skipping "${sourceName}".`);
  return [];
}
