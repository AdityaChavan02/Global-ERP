import { Request, Response, NextFunction } from "express";
import prisma from "../prisma/client";

/**
 * Once a request has been decided, it must leave everyone's "waiting for you" list, whichever screen it was decided on.
 * Only entries that existed before the decision are closed: the next person in a chain gets a new one during the same
 * call, and that one stays waiting.
 */
const DECIDING: RegExp[] = [
    /^\/leave\/([^/]+)\/decide$/,
    /^\/comp-off\/([^/]+)\/decide-work$/,
    /^\/reimbursements\/([^/]+)\/decide$/,
    /^\/attendance\/regularisations\/([^/]+)\/decide$/,
    /^\/requisitions\/([^/]+)\/decide$/,
    /^\/salary-proposals\/([^/]+)\/(?:director|finance)$/,
    /^\/training\/requests\/([^/]+)\/decide$/,
    /^\/late-stay\/([^/]+)\/decide$/,
    /^\/arrear-requests\/([^/]+)\/decide$/,
    /^\/grievances\/([^/]+)\/(?:status|assign)$/,
];
const QUICK = /^\/notifications\/([^/]+)\/quick-decide$/;

export function settleDecided(req: Request, res: Response, next: NextFunction) {
    if (req.method !== "PATCH" && req.method !== "POST") return next();
    const path = req.path;
    const quick = QUICK.exec(path);
    const id = quick ? null : DECIDING.map((r) => r.exec(path)).find(Boolean)?.[1];
    if (!quick && !id) return next();
    const started = new Date();
    res.on("finish", () => {
        if (res.statusCode >= 300) return;
        void (async () => {
            const entity = id ?? (await prisma.notification.findUnique({ where: { id: quick![1] }, select: { relatedEntityId: true } }))?.relatedEntityId;
            if (!entity) return;
            await prisma.notification.updateMany({
                where: { relatedEntityId: entity, requiresAction: true, actionTakenAt: null, createdAt: { lt: started } },
                data: { actionTakenAt: new Date() },
            });
        })().catch((e) => console.error("[settle] could not close waiting entries:", e?.message ?? e));
    });
    next();
}
