import { Request, Response } from "express";
import prisma from "../prisma/client";
import { HiringPipeline } from "../services/hiringPipeline.service";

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
