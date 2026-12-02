import { Request, Response, NextFunction } from "express";

/**
 * Basic hardening that needs no extra packages:
 *  - security headers on every response;
 *  - a request-rate limiter (in memory, per address) used on sign-in, the public token pages and the API as a whole;
 *  - an origin allow-list for browsers (CORS).
 */

/** What a database or library says when it fails: never something a person using the app should see. */
const TECHNICAL = /prisma|invocation|invalid `|\n|\bat \w|ECONN|ENOENT|EACCES|syntax|relation "|column |constraint|violates|undefined|null \(|\{|\//i;
const GENERIC = "Something went wrong. Please try again.";

/** On a server failure the browser gets a plain sentence; the detail stays in the server log. */
export function hideInternalErrors(req: Request, res: Response, next: NextFunction) {
  const json = res.json.bind(res);
  res.json = (body: any) => {
    if (res.statusCode < 500 || res.statusCode === 503 || !body || typeof body !== "object") return json(body);
    const { error, details, stack, message, ...rest } = body;
    if (error || details || stack) console.error("[500]", req.method, req.path, error ?? details ?? stack);
    const friendly = typeof message === "string" && message.length < 160 && !TECHNICAL.test(message) ? message : GENERIC;
    return json({ ...rest, success: false, message: friendly, error: friendly });
  };
  next();
}

export function securityHeaders(req: Request, res: Response, next: NextFunction) {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet"); // a private app: nothing here is for search engines
    // Declared crawlers are turned away outright. (One that lies about what it is still meets sign-in and rate limits.)
    if (/bot\b|bot\/|crawl|spider|scrapy|python-requests|GPTBot|ClaudeBot|CCBot|Bytespider/i.test(String(req.headers["user-agent"] ?? "")) && !req.path.startsWith("/iclock") && !req.path.startsWith("/internal")) {
        return void res.status(403).json({ message: "Automated access is not allowed." });
    }
    res.setHeader("X-Frame-Options", "SAMEORIGIN"); // the app previews its own files; no other site may frame it
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Permissions-Policy", "camera=(self), microphone=(), geolocation=(self)");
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

/**
 * Rate-limit key for the API as a whole: the signed-in person, so a whole office behind one internet address does not
 * share one allowance. Anyone not signed in is counted by address. The token is verified, so it cannot be forged to dodge a limit.
 */
import jwt from "jsonwebtoken";
import { jwtSecret } from "../config/secrets";
export function personOrAddress(req: Request): string {
    const raw = (req as Request & { cookies?: Record<string, string> }).cookies?.access_token
        ?? req.headers.cookie?.split(";").map((c) => c.trim()).find((c) => c.startsWith("access_token="))?.slice("access_token=".length)
        ?? req.headers.authorization?.split(" ")[1];
    if (raw) {
        try {
            const d = jwt.verify(raw, jwtSecret(), { algorithms: ["HS256"] }) as { id?: number };
            if (d?.id != null) return `u:${d.id}`;
        } catch { /* fall through to the address */ }
    }
    return `ip:${req.ip}`;
}
