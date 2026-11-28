import multer from "multer";
import { Request, Response, NextFunction } from "express";
import { documentUploadFileFilter, contentMatchesExtension } from "../utils/uploadValidation";
import { PUBLIC_UPLOAD_FOLDER, PUBLIC_UPLOAD_MAX } from "../utils/storageAccess";

/**
 * Shared upload handling. Candidates upload before they have a login, so someone who is not signed in may only add to
 * the candidate folders and only small files. Every file's first bytes must match what its name says it is.
 */
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 25 * 1024 * 1024, files: 1, fields: 10 },
    fileFilter: documentUploadFileFilter,
});

const refuse = (res: Response, status: number, error: string) => res.status(status).json({ success: false, error });

export function uploadDocumentMiddleware(req: Request, res: Response, next: NextFunction) {
    upload.single("file")(req, res, (err: unknown) => {
        if (err) return refuse(res, 400, err instanceof Error ? err.message : "File upload failed.");
        const file = req.file;
        if (file && !contentMatchesExtension(file.originalname, file.buffer)) {
            return refuse(res, 400, "The file does not look like what its name says. Upload a real PDF, JPG, PNG or WEBP.");
        }
        if (!(req as Request & { user?: unknown }).user) {
            const folder = String(req.body?.folder ?? "").replace(/^\/+|\/+$/g, "");
            if (!PUBLIC_UPLOAD_FOLDER.test(folder)) return refuse(res, 401, "Sign in to upload here.");
            if (file && file.size > PUBLIC_UPLOAD_MAX) return refuse(res, 400, "Files up to 10 MB are accepted.");
        }
        next();
    });
}
