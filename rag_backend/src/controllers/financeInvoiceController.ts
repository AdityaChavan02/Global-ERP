import { Response } from "express";
import multer from "multer";
import { AuthRequest } from "../middleware/authMiddleware";
import { uploadToStorage } from "../config/supabase-storage";
import { extractInvoiceFields } from "../services/invoiceOcr.service";

const ALLOWED = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/heic",
]);

const uploader = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED.has(file.mimetype)) cb(null, true);
    else cb(new Error(`Unsupported file type: ${file.mimetype}. Upload a PDF or an image.`));
  },
});

/** Multer middleware for the upload route (no global Express error handler). */
export const invoiceUploadMiddleware = (req: AuthRequest, res: Response, next: (err?: unknown) => void) => {
  uploader.single("file")(req as any, res as any, (err: unknown) => {
    if (err) {
      const message = err instanceof Error ? err.message : "File upload failed.";
      return res.status(400).json({ success: false, error: message });
    }
    next();
  });
};

/**
 * POST /api/finance/invoice/upload
 * Accepts one PDF/image, stores it, runs OCR, returns the extracted fields
 * for the user to verify. The document is stored even if OCR fails, so the
 * user can still file the record manually against it.
 */
export const uploadInvoice = async (req: AuthRequest, res: Response) => {
  try {
    const file = (req as any).file as Express.Multer.File | undefined;
    if (!file) {
      return res.status(400).json({ success: false, error: "No file uploaded (field name: file)" });
    }

    const stored = await uploadToStorage(file.buffer, file.originalname, file.mimetype, "invoices");

    let extracted;
    let ocrError: string | null = null;
    try {
      extracted = await extractInvoiceFields(file.buffer, file.mimetype);
    } catch (e: any) {
      ocrError = e?.message || "OCR extraction didn't go through.";
      extracted = { invoiceNumber: null, date: null, particulars: null, amount: null, raw: { error: ocrError } };
    }

    return res.json({
      success: true,
      ocrError,
      documentUrl: stored.downloadURL,
      storagePath: stored.storagePath,
      extracted: {
        invoiceNumber: extracted.invoiceNumber,
        date: extracted.date,
        particulars: extracted.particulars,
        amount: extracted.amount,
      },
      extractedMetadata: extracted.raw,
    });
  } catch (error: any) {
    console.error("[Finance Invoice] upload failed:", error);
    return res.status(500).json({ success: false, error: error.message || "Upload didn't go through" });
  }
};

/**
 * POST /api/finance/invoice/confirm
 * Persists a user-verified billing / collection record. Written through
 * req.db so RLS enforces rls.project_financial_editable(project_id).
 */
export const confirmInvoice = async (req: AuthRequest, res: Response) => {
  try {
    const { projectId, recordType, invoiceNumber, date, particulars, amount, documentUrl, extractedMetadata } = req.body ?? {};

    if (!projectId || typeof projectId !== "string") {
      return res.status(400).json({ success: false, error: "projectId is required" });
    }
    const type = String(recordType || "").toUpperCase();
    if (type !== "BILLING" && type !== "COLLECTION") {
      return res.status(400).json({ success: false, error: "recordType must be BILLING or COLLECTION" });
    }
    const parsedDate = new Date(date);
    if (Number.isNaN(parsedDate.getTime())) {
      return res.status(400).json({ success: false, error: "date is required and must be a valid date" });
    }
    const parsedAmount = typeof amount === "number" ? amount : Number(amount);
    if (!Number.isFinite(parsedAmount)) {
      return res.status(400).json({ success: false, error: "amount is required and must be a number" });
    }

    const record = await req.db!.projectFinanceRecord.create({
      data: {
        projectId,
        recordType: type,
        invoiceNumber: invoiceNumber ? String(invoiceNumber) : null,
        date: parsedDate,
        particulars: particulars ? String(particulars) : null,
        amount: parsedAmount,
        documentUrl: documentUrl ? String(documentUrl) : null,
        extractedMetadata: extractedMetadata ?? undefined,
        uploadedBy: req.user?.empno || req.user?.employee_id || "unknown",
      },
    });

    return res.status(201).json({ success: true, record });
  } catch (error: any) {
    // A Prisma RLS rejection surfaces here (WITH CHECK violation / 0 rows).
    console.error("[Finance Invoice] confirm failed:", error);
    if (error?.code === "P2003") {
      return res.status(400).json({ success: false, error: "Unknown projectId" });
    }
    return res.status(500).json({ success: false, error: "We couldn't save the record (you may not have edit rights for this project) just now. Please try again." });
  }
};
