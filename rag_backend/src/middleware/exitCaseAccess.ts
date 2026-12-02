import { Response, NextFunction } from "express";
import { HrmsRequest } from "./rbac";
import { areaLevelFor, requireArea } from "../utils/areaAccess";
import prisma from "../prisma/client";

/**
 * An exit case belongs to Separation (HR). Finance holds the settlement and no-dues parts of it, and needs the case to
 * work on them. Without Separation a person sees only who is leaving and when, plus their own part, never the exit
 * interview or the handover; and a save changes nothing but their own part of a case HR has already opened.
 */
export const exitCaseAccess = async (req: HrmsRequest, res: Response, next: NextFunction) => {
    try {
        if (!req.user?.id) return res.status(401).json({ success: false, message: "Authentication required" });
        if (await areaLevelFor(req, "separation")) return requireArea("separation")(req, res, next);
        const read = req.method === "GET" || req.method === "HEAD";
        const levels = { settlement: await areaLevelFor(req, "exit_settlement"), noDues: await areaLevelFor(req, "exit_nodues") };
        const mine = Object.entries(levels).filter(([, l]) => (read ? !!l : l === "edit")).map(([k]) => k);
        if (!mine.length) return res.status(403).json({ success: false, message: "You do not have access to this area." });
        if (!read) {
            const found = await prisma.exitCase.findUnique({ where: { employeeId: String(req.params.empNo) }, select: { id: true } });
            if (!found) return res.status(403).json({ success: false, message: "HR has to open the exit first." });
            const body = (req.body ?? {}) as Record<string, unknown>;
            req.body = Object.fromEntries(mine.filter((k) => k in body).map((k) => [k, body[k]]));
        }
        const original = res.json.bind(res);
        const cut = (v: unknown): unknown => {
            if (Array.isArray(v)) return v.map(cut);
            if (v && typeof v === "object" && !(v instanceof Date)) {
                return Object.fromEntries(Object.entries(v as Record<string, unknown>)
                    .filter(([k]) => !["exitInterview", "handover", "interviewToken", "interviewTokenExpiresAt"].includes(k))
                    .map(([k, x]) => [k, k === "data" ? cut(x) : x]));
            }
            return v;
        };
        res.json = ((body: unknown) => original(cut(body))) as typeof res.json;
        (req as { moduleElevated?: boolean }).moduleElevated = true;
        next();
    } catch (e) { next(e); }
};
