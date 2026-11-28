import { Request, Response, NextFunction } from "express";

/**
 * Shapes of input no screen ever sends and attacks do: keys that reach into an object's prototype, data nested absurdly
 * deep, and enormous lists. Refused before any handler sees them.
 */
const FORBIDDEN = new Set(["__proto__", "constructor", "prototype"]);

function odd(value: unknown, depth: number): boolean {
    if (depth > 12) return true;
    if (Array.isArray(value)) return value.length > 20_000 || value.some((v) => odd(v, depth + 1));
    if (value && typeof value === "object") return Object.keys(value).some((k) => FORBIDDEN.has(k) || odd((value as Record<string, unknown>)[k], depth + 1));
    return false;
}

export function sanitizeInput(req: Request, res: Response, next: NextFunction) {
    if (req.body && typeof req.body === "object" && odd(req.body, 0)) return res.status(400).json({ success: false, message: "That request is not valid." });
    next();
}
