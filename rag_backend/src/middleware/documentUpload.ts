import multer from "multer";
import { Request, Response, NextFunction } from "express";
import { documentUploadFileFilter } from "../utils/uploadValidation";

/**
 * Shared multer config for the (intentionally unauthenticated -
 * candidates upload before any login exists) document upload routes. No
 * global Express error handler exists in this app, so fileFilter
 * rejections are caught here and turned into a clean 400 JSON response
 * instead of falling through to Express's default HTML error page.
 */
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 50 * 1024 * 1024 },
    fileFilter: documentUploadFileFilter,
});

export function uploadDocumentMiddleware(req: Request, res: Response, next: NextFunction) {
    upload.single("file")(req, res, (err: unknown) => {
        if (err) {
            const message = err instanceof Error ? err.message : "File upload failed.";
            return res.status(400).json({ success: false, error: message });
        }
        next();
    });
}
