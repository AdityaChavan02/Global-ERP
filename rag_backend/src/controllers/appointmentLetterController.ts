import { Response } from "express";
import prisma from "../prisma/client";
import { AuthRequest } from "../middleware/authMiddleware";
import { renderAppointmentLetter, AppointmentLetterData } from "../services/appointmentLetterPdf.service";

const db = (req: AuthRequest): typeof prisma => (req.db as typeof prisma | undefined) ?? prisma;

const isoToDmy = (s: unknown): string => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s ?? ""));
    return m ? `${m[3]}/${m[2]}/${m[1]}` : String(s ?? "");
};

/** Turns what HR typed in the dialog (plus the candidate's record) into the letter data. Returns an error text when something is missing. */
export function letterDataFrom(candidate: any, body: any): { data?: AppointmentLetterData; error?: string } {
    const joining = String(body?.joiningDate ?? "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(joining)) return { error: "Choose the joining date." };
    const ctcRaw = Number(String(body?.annualCtc ?? candidate.offeredCtc ?? "").replace(/[^\d.]/g, ""));
    return {
        data: {
            candidateName: candidate.name,
            designation: String(body?.designation ?? "").trim() || candidate.positionTitle,
            department: candidate.department,
            joiningDate: isoToDmy(joining),
            annualCtc: Number.isFinite(ctcRaw) && ctcRaw > 0 ? ctcRaw : null,
            hiringType: candidate.hiringType,
            contractMonths: candidate.contractMonths,
            probationMonths: candidate.probationMonths,
            reportingTo: String(body?.reportingTo ?? "").trim() || null,
            workLocation: String(body?.workLocation ?? "").trim() || null,
        },
    };
}

/** POST /api/recruitment/candidates/:id/appointment-letter/preview  { joiningDate, designation?, annualCtc?, reportingTo? } -> PDF */
export const previewAppointmentLetter = async (req: AuthRequest, res: Response) => {
    try {
        const candidate = await db(req).recruitmentCandidate.findUnique({ where: { id: String(req.params.id) } });
        if (!candidate) return res.status(404).json({ success: false, error: "We couldn't find candidate. It may have been moved or removed." });
        const { data, error } = letterDataFrom(candidate, req.body);
        if (!data) return res.status(400).json({ success: false, error });
        const pdf = await renderAppointmentLetter(data);
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `inline; filename="Appointment_${candidate.name.replace(/[^A-Za-z0-9]+/g, "_")}.pdf"`);
        return res.send(pdf);
    } catch (e: any) {
        console.error("[Recruitment] appointment letter preview error:", e);
        return res.status(500).json({ success: false, error: "Could not draw the letter." });
    }
};
