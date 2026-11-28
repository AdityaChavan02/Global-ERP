import { Request, Response, NextFunction } from "express";

/**
 * Links people submit (CVs, attachments, claim sheets) are later clicked by someone else, often HR. A link that runs
 * code instead of opening a page ("javascript:", HTML "data:") is refused wherever it arrives.
 */
const URL_KEY = /(url|uri|link|href)s?$/i;
const RUNS_CODE = /^[\s\u0000-\u001f]*(javascript|vbscript|data(?!:image\/(png|jpe?g|webp);))\s*:/i;

function unsafe(value: unknown, key: string, depth: number): boolean {
    if (depth > 6 || value === null || value === undefined) return false;
    if (typeof value === "string") return URL_KEY.test(key) && RUNS_CODE.test(value.replace(/[\t\r\n]/g, ""));
    if (Array.isArray(value)) return value.some((v) => unsafe(v, key, depth + 1));
    if (typeof value === "object") return Object.entries(value as Record<string, unknown>).some(([k, v]) => unsafe(v, k, depth + 1));
    return false;
}

export function safeLinks(req: Request, res: Response, next: NextFunction) {
    if (req.body && typeof req.body === "object" && unsafe(req.body, "", 0)) {
        return res.status(400).json({ success: false, message: "That link is not allowed." });
    }
    next();
}
