import { NextFunction, Request, Response } from "express";
import { attendanceStamp } from "../services/attendancePulse";

/**
 * Reuses a slow page's answer while nothing has been saved since (the same change stamp the screens poll), for five
 * minutes at most. Per person, and placed after the access checks. In memory: the server is one instance.
 */
const MAX_AGE_MS = 5 * 60_000;
const kept = new Map<string, { stamp: number; at: number; body: unknown }>();
const building = new Map<string, Promise<void>>();

export async function stampCache(req: Request & { user?: { id?: number } }, res: Response, next: NextFunction) {
    const key = `${req.user?.id}|${req.originalUrl}`;
    await building.get(key);
    const stamp = attendanceStamp();
    const hit = kept.get(key);
    if (hit && hit.stamp === stamp && Date.now() - hit.at < MAX_AGE_MS) return res.json(hit.body);
    const send = res.json.bind(res);
    res.json = (body: unknown) => {
        if (res.statusCode < 300) {
            if (kept.size >= 200) kept.clear();
            kept.set(key, { stamp, at: Date.now(), body });
        }
        return send(body);
    };
    building.set(key, new Promise<void>((done) => res.once("close", () => { building.delete(key); done(); })));
    next();
}
