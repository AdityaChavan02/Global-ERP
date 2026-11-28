import { Request, Response, NextFunction } from "express";
import { AuditService } from "../services/audit.service";

/**
 * One record for every successful consent, signature and decision, wherever it happens, and for every export or download
 * of people's data, so nothing needed for legal, compliance or incident purposes depends on each screen remembering to
 * log it. Punches and ordinary reading are never recorded.
 */
const DECISION = /(decide|approve|reject|sign\b|ceo-sign|acknowledge|consent|accept|decline|\/rate\b|\/self\b|skip-self|\/close\b|\/remind\b|settlement|no-?dues|late-stay|requisitions|regularisations|salary-proposals|\/status\b|\/assign\b|push\/(un)?subscribe|\/medical\b|final-approval|\/outcome|\/enrol\b|\/access\b|\/templates?\b|\/delete\b)/i;
const EXPORT = /(\/export\b|export\.|\.csv\b|\.xlsx\b|\/download\b|\/register\/export|\/pdf\b|\/letter\b|\/certificate\b|signed-url|reveal)/i;
// Only the fields that say what was decided; never the personal details that may travel with a request.
const KEEP = ["decision", "status", "accept", "note", "remark", "reason", "graceMinutes", "rating", "outcome", "assigneeEmpno"];

export function decisionAudit(req: Request, res: Response, next: NextFunction) {
    const path = req.originalUrl.split("?")[0];
    const write = ["POST", "PUT", "PATCH", "DELETE"].includes(req.method);
    // Deleting anything is a decision too.
    const decision = write && (req.method === "DELETE" || DECISION.test(path));
    const exported = EXPORT.test(path) && (req.method === "GET" || req.method === "POST");
    if (!decision && !exported) return next();
    const body = (req.body ?? {}) as Record<string, unknown>;
    const kept = Object.fromEntries(KEEP.filter((k) => body[k] !== undefined).map((k) => [k, typeof body[k] === "string" ? (body[k] as string).slice(0, 500) : body[k]]));
    res.on("finish", () => {
        if (res.statusCode >= 300) return;
        const user = (req as Request & { user?: { id?: number; employee_id?: string } }).user;
        // Candidate links carry a secret in the address: keep it out of the record.
        const safePath = path.replace(/(\/public\/[^/]+\/)[^/]+/, "$1…").replace(/cand_[0-9a-f]+/gi, "cand_…");
        AuditService.logAction({
            userId: user?.id,
            action: `${req.method} ${safePath}`.slice(0, 190),
            moduleName: exported && !decision ? "Exports" : "Decisions",
            targetEmpno: user?.employee_id,
            newValue: { ...kept, ip: req.ip, device: String(req.headers["user-agent"] ?? "").slice(0, 200) },
        }).catch((e: unknown) => console.error("[audit] could not record:", e));
    });
    next();
}
