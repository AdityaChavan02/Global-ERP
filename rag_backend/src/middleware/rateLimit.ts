import { Response, NextFunction } from "express";
import { AuthRequest } from "./authMiddleware";

/**
 * Minimal in-memory sliding-window rate limiter. This app runs as a single
 * Node process per deployment (see rag_backend/Dockerfile - one container,
 * no clustering), so an in-memory store is sufficient and avoids pulling in
 * Redis for something this small. If the app is ever horizontally scaled,
 * this should move to a shared store.
 *
 * Used for sensitive, scriptable-enumeration-prone actions (Section 8:
 * "Rate limiting on the reveal-sensitive-data action") - not a general
 * substitute for infra-level DDoS protection.
 */

type Bucket = { count: number; windowStart: number };
const buckets = new Map<string, Bucket>();

// Periodic sweep so the map doesn't grow unbounded across long process
// uptimes (Render containers can run for weeks between deploys).
setInterval(() => {
    const now = Date.now();
    for (const [key, bucket] of buckets) {
        if (now - bucket.windowStart > 60 * 60 * 1000) buckets.delete(key);
    }
}, 15 * 60 * 1000).unref();

export function createRateLimiter(opts: {
    windowMs: number;
    max: number;
    keyFn?: (req: AuthRequest) => string;
    message?: string;
}) {
    return (req: AuthRequest, res: Response, next: NextFunction) => {
        const key = opts.keyFn ? opts.keyFn(req) : `${req.user?.id ?? "anon"}:${req.ip}`;
        const now = Date.now();
        const existing = buckets.get(key);

        if (!existing || now - existing.windowStart > opts.windowMs) {
            buckets.set(key, { count: 1, windowStart: now });
            return next();
        }

        if (existing.count >= opts.max) {
            return res.status(429).json({
                success: false,
                message: opts.message ?? "Too many requests. Please try again later.",
            });
        }

        existing.count += 1;
        next();
    };
}
