import { Response, NextFunction } from "express";
import { AuthRequest } from "./authMiddleware";
import { buildRlsClaims } from "../auth/rlsClaims";
import { createRlsClient } from "../prisma/rlsClient";

/**
 * Attaches an RLS-bound Prisma client to `req.db`, built from the caller's
 * JWT claims. Mount AFTER `authMiddleware` + `requireAuth` on route groups
 * that have been migrated to the project-centric RBAC model.
 *
 * Not global: while the rollout is in progress, only migrated route groups
 * both (a) have Postgres RLS policies in place and (b) call `req.db`. Every
 * other route keeps using the global `prisma` client (which bypasses RLS)
 * so unmigrated features keep working unchanged.
 *
 * If the RLS client can't be constructed (e.g. `RLS_DATABASE_URL` unset),
 * this fails the request rather than silently falling back to the
 * bypass-RLS client — a migrated route must never serve unfiltered data.
 */
export const attachRlsDb = (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user?.id) {
        return res.status(401).json({ success: false, message: "Authentication required" });
    }
    try {
        req.db = createRlsClient(buildRlsClaims(req.user));
        next();
    } catch (err) {
        console.error("[RLS] Failed to build request-scoped client:", err);
        res.status(500).json({ success: false, message: "Failed to establish a secure database context" });
    }
};
