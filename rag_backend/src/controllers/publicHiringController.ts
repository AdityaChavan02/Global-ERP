import { Request, Response } from "express";
import prisma from "../prisma/client";
import { HiringPipeline } from "../services/hiringPipeline.service";
import { loadCtcPolicy } from "../services/payrollPolicy.service";
import { NotificationService } from "../services/notification.service";
import { RESCISSION_REASONS } from "./offerRescissionController";
import { usersHolding } from "../utils/areaAccess";

// Public, unauthenticated. The candidate opens the offer / agreement by its
// token and signs with a typed name. Bypass client on purpose - the token is
// the only credential.

const clientIp = (req: Request) =>
    (req.headers["x-forwarded-for"] as string || "").split(",")[0].trim() || req.socket.remoteAddress || undefined;

/** GET /api/public/offer/:token */
export const getOffer = async (req: Request, res: Response) => {
    const offer = await prisma.offerLetter.findUnique({ where: { acceptance_token: String(req.params.token) } });
    if (!offer) return res.status(404).json({ success: false, error: "This offer link is not valid." });
    return res.json({
        success: true,
        offer: {
            candidateName: offer.candidate_name,
            department: offer.department,
            designation: offer.designation,
            annualCtc: offer.annual_ctc,
            joiningDate: offer.joining_date,
            offerLetterNumber: offer.offer_letter_number,
            acceptedAt: offer.accepted_at,
            acceptanceName: offer.acceptance_name,
            policy: await loadCtcPolicy(),
        },
    });
};

/** POST /api/public/offer/:token/accept  { name } */
export const acceptOffer = async (req: Request, res: Response) => {
    try {
        const name = String(req.body?.name || "").trim();
        if (!name) return res.status(400).json({ success: false, error: "Type your full name to accept." });
        const out = await HiringPipeline.acceptOffer(String(req.params.token), name, clientIp(req));
        return res.json({ success: true, alreadyAccepted: !!out.alreadyAccepted });
    } catch (e: any) {
        return res.status(400).json({ success: false, error: e.message });
    }
};

/** POST /api/public/offer/:token/decline  { reason, note? } - the candidate turns the offer down themselves. */
export const declineOffer = async (req: Request, res: Response) => {
    try {
        const offer = await prisma.offerLetter.findUnique({ where: { acceptance_token: String(req.params.token) } });
        if (!offer) return res.status(404).json({ success: false, error: "This offer link is not valid." });
        if (offer.accepted_at) return res.status(400).json({ success: false, error: "You have already accepted this offer. Please contact HR to withdraw." });
        const reason = String(req.body?.reason ?? "").trim();
        if (!RESCISSION_REASONS.includes(reason)) return res.status(400).json({ success: false, error: "Choose a reason from the list." });
        const note = String(req.body?.note ?? "").trim().slice(0, 1000) || null;
        const candId = offer.recruitment_candidate_id;
        if (candId) {
            await prisma.offerRescission.create({ data: { candidateId: candId, reason, note, source: "CANDIDATE", recordedBy: null } });
            await prisma.recruitmentCandidate.update({ where: { id: candId }, data: { stage: "Withdrawn" } }).catch(() => undefined);
        }
        await prisma.offerLetter.update({ where: { id: offer.id }, data: { acceptance_token: null } });
        const hr = await usersHolding("recruitment", "edit");
        for (const id of [...new Set(hr.map((x) => x.employee_id).filter(Boolean) as string[])]) {
            await NotificationService.send({
                recipientEmployeeId: id, type: "offer_declined", title: `${offer.candidate_name} declined the offer`,
                body: `${offer.candidate_name} (${offer.designation}) turned the offer down. Reason: ${reason}${note ? `. ${note}` : ""}`,
                relatedEntityType: "OfferLetter", relatedEntityId: String(offer.id), requiresAction: true, dedupeKey: `offer-declined:${offer.id}:${id}`,
            }).catch(() => undefined);
        }
        return res.json({ success: true });
    } catch (e: any) {
        console.error("[publicHiring] decline error:", e);
        return res.status(500).json({ success: false, error: "Could not record your reply." });
    }
};

/** GET /api/public/offer-decline-reasons */
export const declineReasons = (_req: Request, res: Response) => res.json({ success: true, data: RESCISSION_REASONS });

/** GET /api/public/agreement/:token */
export const getAgreement = async (req: Request, res: Response) => {
    const a = await prisma.agreement.findUnique({ where: { candidateToken: String(req.params.token) } });
    if (!a) return res.status(404).json({ success: false, error: "This agreement link is not valid." });
    return res.json({
        success: true,
        agreement: {
            candidateName: a.candidateName,
            department: a.department,
            designation: a.designation,
            joiningDate: a.joiningDate,
            status: a.status,
            ceoSignatureName: a.ceoSignatureName,
            ceoSignedAt: a.ceoSignedAt,
            candidateSignatureName: a.candidateSignatureName,
            candidateSignedAt: a.candidateSignedAt,
        },
    });
};

/** POST /api/public/agreement/:token/sign  { name } */
export const signAgreement = async (req: Request, res: Response) => {
    try {
        const name = String(req.body?.name || "").trim();
        if (!name) return res.status(400).json({ success: false, error: "Type your full name to sign." });
        const out = await HiringPipeline.candidateSign(String(req.params.token), name, clientIp(req));
        return res.json({ success: true, alreadySigned: !!out.alreadySigned });
    } catch (e: any) {
        return res.status(400).json({ success: false, error: e.message });
    }
};
