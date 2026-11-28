import { Request, Response, NextFunction } from "express";
import { authMiddleware } from "./authMiddleware";
import { requireAuth } from "./rbac";
import { requireArea } from "../utils/areaAccess";

/** HR staff who handle onboarding: sign-in plus the onboarding module (reading needs view, changing needs edit). */
export const onboardingStaff = [authMiddleware, requireAuth, requireArea("onboarding")];

// A candidate has no login. Their link carries a long random id, which is the only thing that lets them in. Ids that
// can be guessed (the old "cand_<time>" ones) are not accepted without a staff sign-in.
const UNGUESSABLE = /^(cand_[0-9a-f]{32}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

export function candidateOrStaff(req: Request, res: Response, next: NextFunction) {
    const id = String(req.params?.candidateId ?? (req.body as { candidateId?: unknown } | undefined)?.candidateId ?? "");
    if (UNGUESSABLE.test(id)) return next();
    const run = (i: number): void => {
        if (i >= onboardingStaff.length) return next();
        (onboardingStaff[i] as (r: Request, s: Response, n: NextFunction) => unknown)(req, res, () => run(i + 1));
    };
    run(0);
}
