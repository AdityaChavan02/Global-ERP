import { v2 as cloudinary } from "cloudinary";
import { execFile } from "child_process";
import * as path from "path";
import * as fs from "fs";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

/**
 * Comprehensive metadata for an extracted PDF image.
 * Stores as much detail as possible for smart retrieval.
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
 * Extract individual images from a PDF buffer using a PyMuPDF (fitz) child process.
 * PyMuPDF is significantly more robust at extracting images than pdf-lib.
 * Each image is uploaded to Cloudinary and returned with comprehensive metadata.
 */
export async function extractPdfImages(
  pdfBuffer: Buffer,
  sourceName: string,
  pageTexts: string[] // We still accept this to maintain API compatibility, though python script extracts its own
): Promise<ExtractedPdfImage[]> {
  const extractedImages: ExtractedPdfImage[] = [];
  
  // 1. Write the PDF buffer to a temporary file for the Python script to read
  const tempPdfPath = path.join(process.cwd(), `temp_${Date.now()}_${Math.random().toString(36).substring(7)}.pdf`);
  fs.writeFileSync(tempPdfPath, pdfBuffer);
  
  let scriptPath = path.join(__dirname, "extract_images_fitz.py");
  if (!fs.existsSync(scriptPath)) {
    scriptPath = path.join(process.cwd(), "src/services/rag/databaseService/extract_images_fitz.py");
  }
  let tempDirToClean = "";

  try {
    console.log(`[PdfImageExtractor] Running PyMuPDF (fitz) on "${sourceName}"...`);
    
    // 2. Execute the python script
    // Note: 'python' must be in the environment PATH
    const { stdout, stderr } = await execFileAsync("python", [scriptPath, tempPdfPath], { maxBuffer: 1024 * 1024 * 10 });
    
    if (stderr && !stderr.includes("Tesseract")) {
      console.warn(`[PdfImageExtractor] Python stderr:`, stderr);
    }

    // 3. Parse the JSON output
    // The python script might output other logs before the JSON, so find the JSON part
    const jsonStr = stdout.substring(stdout.indexOf("{"));
    const result = JSON.parse(jsonStr);

    if (result.error || !result.success) {
      throw new Error(result.error || "Unknown extraction error");
    }

    tempDirToClean = result.tempDir;
    const imagesMeta: any[] = result.images || [];
    const totalPages: number = result.totalPages || 0;
    
    console.log(`[PdfImageExtractor] PyMuPDF extracted ${imagesMeta.length} images from "${sourceName}" (${totalPages} pages). Uploading to Cloudinary...`);

    // 4. Upload each extracted image to Cloudinary (with retry)
    for (const meta of imagesMeta) {
      const tempImgPath = meta.tempFilePath;
      
      try {
        if (!fs.existsSync(tempImgPath)) continue;
        
        // Retry logic: 1 retry with 2s delay
        let uploadRes: any = null;
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            uploadRes = await cloudinary.uploader.upload(tempImgPath, {
              resource_type: "image",
              public_id: `rag_images/${sourceName}_p${meta.pageNumber}_${meta.imageHash.substring(0, 8)}`,
              folder: "rag_extracted_images",
              overwrite: true,
              context: {
                source: sourceName,
                page: String(meta.pageNumber),
                dimensions: `${meta.width}x${meta.height}`,
                caption: (meta.captionText || "").substring(0, 200),
                alt_text: (meta.altText || "").substring(0, 200),
              }
            });
            break; // success
          } catch (retryErr: any) {
            if (attempt === 0) {
              console.warn(`[PdfImageExtractor] Cloudinary upload attempt 1 failed for page ${meta.pageNumber}, retrying in 2s...`);
              await new Promise(r => setTimeout(r, 2000));
            } else {
              throw retryErr;
            }
          }
        }

        if (!uploadRes) continue;
        
        extractedImages.push({
          cloudinaryUrl: uploadRes.secure_url,
          imageHash: meta.imageHash,
          objectNumber: meta.objectNumber,
          pageNumber: meta.pageNumber,
          totalPages: totalPages,
          width: meta.width,
          height: meta.height,
          bbox: meta.bbox || null,
          colorSpace: meta.colorSpace,
          format: meta.format,
          sizeBytes: meta.sizeBytes,
          pageText: meta.pageText,
          textBefore: meta.textBefore,
          textAfter: meta.textAfter,
          captionText: meta.captionText,
          nearbyHeadings: meta.nearbyHeadings,
          contextKeywords: meta.contextKeywords,
          altText: meta.altText || "",
          sourceDocument: sourceName
        });
        
        console.log(`[PdfImageExtractor] → Cloudinary: ${uploadRes.secure_url}`);
      } catch (uploadErr: any) {
        console.warn(`[PdfImageExtractor] Cloudinary upload failed for page ${meta.pageNumber}:`, uploadErr.message);
      }
    }

  } catch (err: any) {
    console.error(`[PdfImageExtractor] Failed to extract images via PyMuPDF:`, err.message, err.stack);
  } finally {
    // Cleanup temporary files
    try {
      if (fs.existsSync(tempPdfPath)) {
        fs.unlinkSync(tempPdfPath);
      }
      if (tempDirToClean && fs.existsSync(tempDirToClean)) {
        // Clean up the temp images
        const files = fs.readdirSync(tempDirToClean);
        for (const file of files) {
          fs.unlinkSync(path.join(tempDirToClean, file));
        }
        fs.rmdirSync(tempDirToClean);
      }
    } catch (cleanupErr) {
      console.warn("[PdfImageExtractor] Failed to clean up temp files:", cleanupErr);
    }
  }

  return extractedImages;
}
