import { Response } from "express";
import prisma from "../prisma/client";
import { AuthRequest } from "../middleware/authMiddleware";

// Candidates sometimes turn an offer down. HR records why, and what was done about it, so the reasons can be studied.
const db = (req: AuthRequest): typeof prisma => (req.db as typeof prisma | undefined) ?? prisma;
const actor = (req: AuthRequest) => req.user?.employee_id ?? req.user?.empno ?? "";

export const RESCISSION_REASONS = [
    "Better offer elsewhere", "Salary lower than expected", "Current employer counter-offered", "Location or travel distance", "Personal or family reasons",
    "Higher studies", "Joining date or notice period", "Role or work not as expected", "We couldn't be reached just now. Please try again.", "Other",
];

/** GET /api/recruitment/rescission-reasons */
export const listRescissionReasons = async (_req: AuthRequest, res: Response) => res.json({ success: true, data: RESCISSION_REASONS });

/** POST /api/recruitment/candidates/:id/offer-rescinded  { reason, note?, followUp? } */
export const recordRescission = async (req: AuthRequest, res: Response) => {
    try {
        const id = String(req.params.id);
        const reason = String(req.body?.reason ?? "").trim();
        if (!RESCISSION_REASONS.includes(reason)) return res.status(400).json({ success: false, error: "Choose the reason from the list." });
        const c = await db(req).recruitmentCandidate.findUnique({ where: { id } });
        if (!c) return res.status(404).json({ success: false, error: "Candidate not found" });
        if (!["Offer", "Onboarding"].includes(c.stage)) return res.status(400).json({ success: false, error: "Only a candidate who has an offer can be recorded as withdrawing." });
        const note = String(req.body?.note ?? "").trim().slice(0, 1000) || null;
        const followUp = String(req.body?.followUp ?? "").trim().slice(0, 1000) || null;
        await db(req).offerRescission.create({ data: { candidateId: id, reason, note, followUp, recordedBy: actor(req) || null } });
        await db(req).recruitmentCandidate.update({ where: { id }, data: { stage: "Withdrawn" } });
        // an unaccepted offer link stops working
        await prisma.offerLetter.updateMany({ where: { recruitment_candidate_id: id, accepted_at: null }, data: { acceptance_token: null } });
        const full = await db(req).recruitmentCandidate.findUnique({ where: { id }, include: { rounds: { orderBy: { roundNumber: "asc" } }, submissions: { orderBy: { sentAt: "desc" } }, notesLog: { orderBy: { createdAt: "desc" } } } });
        return res.json({ success: true, candidate: full });
    } catch (e: any) {
        console.error("[Recruitment] rescission error:", e);
        return res.status(500).json({ success: false, error: "Could not save." });
    }
};

/** GET /api/recruitment/rescissions - the reasons, newest first, with a count per reason. */
export const listRescissions = async (req: AuthRequest, res: Response) => {
    const rows = await db(req).offerRescission.findMany({ orderBy: { createdAt: "desc" }, take: 200 });
    const names = new Map((await prisma.recruitmentCandidate.findMany({ where: { id: { in: rows.map((r) => r.candidateId) } }, select: { id: true, name: true, positionTitle: true, department: true } })).map((c) => [c.id, c]));
    const counts: Record<string, number> = {};
    for (const r of rows) counts[r.reason] = (counts[r.reason] ?? 0) + 1;
    return res.json({ success: true, data: rows.map((r) => ({ ...r, candidate: names.get(r.candidateId) ?? null })), counts });
};
