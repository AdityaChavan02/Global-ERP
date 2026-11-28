import crypto from "crypto";
import { Request, Response, NextFunction } from "express";

/**
 * A double tap or a retried request must not raise the same leave, claim or issue twice. The same person sending exactly
 * the same thing again within a few seconds is told it is already sent. A request that failed can be tried again at once.
 */
const WINDOW = 10_000;
const seen = new Map<string, number>();
setInterval(() => { const now = Date.now(); for (const [k, at] of seen) if (now - at > WINDOW) seen.delete(k); }, 60_000).unref();

export function onceOnly(req: Request & { cookies?: Record<string, string> }, res: Response, next: NextFunction) {
    const who = req.cookies?.access_token ?? req.headers.authorization;
    if (!who) return next();
    const key = crypto.createHash("sha256").update(`${who}|${req.originalUrl}|${JSON.stringify(req.body ?? {})}`).digest("hex");
    const at = seen.get(key);
    if (at && Date.now() - at < WINDOW) return res.status(409).json({ success: false, message: "That was just sent. Give it a moment." });
    seen.set(key, Date.now());
    res.on("finish", () => { if (res.statusCode >= 400) seen.delete(key); });
    next();
}
