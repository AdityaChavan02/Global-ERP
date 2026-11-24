import { Request, Response, NextFunction } from "express";

/**
 * Basic hardening that needs no extra packages:
 *  - security headers on every response;
 *  - a request-rate limiter (in memory, per address) used on sign-in, the public token pages and the API as a whole;
 *  - an origin allow-list for browsers (CORS).
 */

export function securityHeaders(req: Request, res: Response, next: NextFunction) {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    res.setHeader("Cross-Origin-Resource-Policy", "same-site");
    if (process.env.NODE_ENV === "production") {
        res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
    if (req.path.startsWith("/api")) res.setHeader("Cache-Control", "no-store");
    res.removeHeader("X-Powered-By");
    next();
}

interface Bucket { count: number; resetAt: number }

/** Allows `max` requests per `windowMs` per key. Over the limit: 429 with a plain message. */
export function rateLimit(opts: { windowMs: number; max: number; key?: (req: Request) => string; message?: string }) {
    const buckets = new Map<string, Bucket>();
    setInterval(() => {
        const now = Date.now();
        for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
    }, Math.max(30_000, opts.windowMs)).unref();
    return (req: Request, res: Response, next: NextFunction) => {
        const key = (opts.key ? opts.key(req) : req.ip) || "unknown";
        const now = Date.now();
        let b = buckets.get(key);
        if (!b || b.resetAt <= now) { b = { count: 0, resetAt: now + opts.windowMs }; buckets.set(key, b); }
        b.count++;
        res.setHeader("RateLimit-Remaining", String(Math.max(0, opts.max - b.count)));
        if (b.count > opts.max) {
            res.setHeader("Retry-After", String(Math.ceil((b.resetAt - now) / 1000)));
            return res.status(429).json({ success: false, message: opts.message ?? "Too many requests. Please wait a little and try again." });
        }
        next();
    };
}

/** Browsers may call the API only from these origins (plus requests with no Origin, such as the app's own proxy). */
export function corsOrigin(): (origin: string | undefined, cb: (err: Error | null, allow?: boolean) => void) => void {
    const allowed = new Set(
        (process.env.CORS_ORIGINS || "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000")
            .split(",").map((s) => s.trim()).filter(Boolean),
    );
    return (origin, cb) => {
        if (!origin || allowed.has(origin)) return cb(null, true);
        return cb(null, false);
    };
}
