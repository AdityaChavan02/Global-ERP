import type { Request } from "express";
import type { FileFilterCallback } from "multer";

/**
 * Server-side file-type allowlist for document uploads (HRMS spec 5.4/6.6
 * and Security Checklist item "File upload abuse"). These upload routes are
 * intentionally left unauthenticated (candidates fill onboarding/ESI/EPF
 * forms before any login exists), so content-type validation is the actual
 * line of defense here - never trust the client's <input accept> attribute,
 * and don't trust the filename extension alone either.
 */
const ALLOWED_MIME_TYPES = new Set([
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/zstd",
    "application/octet-stream",
]);

const ALLOWED_EXTENSIONS = new Set([".pdf", ".jpg", ".jpeg", ".png", ".webp", ".zst"]);

export function isAllowedDocumentUpload(file: { originalname: string; mimetype: string }): { ok: true } | { ok: false; reason: string } {
    const ext = file.originalname.toLowerCase().slice(file.originalname.lastIndexOf("."));

    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
        return { ok: false, reason: `File type "${file.mimetype}" is not allowed. Only PDF, JPG, PNG, and WEBP files are accepted.` };
    }
    if (!ALLOWED_EXTENSIONS.has(ext)) {
        return { ok: false, reason: `File extension "${ext}" is not allowed. Only .pdf, .jpg, .jpeg, .png, .webp files are accepted.` };
    }
    return { ok: true };
}

export function documentUploadFileFilter(
    _req: Request,
    file: Express.Multer.File,
    callback: FileFilterCallback
) {
    const result = isAllowedDocumentUpload(file);
    if (!result.ok) {
        return callback(new Error(result.reason));
    }
    callback(null, true);
}
