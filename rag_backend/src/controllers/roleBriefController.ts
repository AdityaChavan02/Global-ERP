import { companyName } from "../config/companyName";
import crypto from "crypto";
import { Request, Response } from "express";
import prisma from "../prisma/client";
import { AuthRequest } from "../middleware/authMiddleware";
import { sendEmail } from "../services/mailService";
import { NotificationService } from "../services/notification.service";
import { WORK_MODE_LABEL, ctcText } from "../utils/roleBrief";

const db = (req: AuthRequest): typeof prisma => (req.db as typeof prisma | undefined) ?? prisma;
const origin = (req: Request) => req.get("origin") || process.env.CLIENT_URL || "http://localhost:5173";
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string));
const para = (s: string) => esc(s).replace(/\n/g, "<br>");
export const COMPANY_SITE = process.env.COMPANY_WEBSITE || "https://www.enggclusterpune.com";

/** What the candidate sees: from the role, never the internal notes. */
export function briefOf(role: any, candidateName: string) {
    return {
        company: `${companyName}`,
        website: COMPANY_SITE,
        candidateName,
        title: role.title,
        department: role.department,
        hiringType: role.hiringType,
        contractMonths: role.contractMonths,
        probationMonths: role.probationMonths,
        workMode: role.workMode ? WORK_MODE_LABEL[role.workMode] ?? role.workMode : null,
        workLocation: role.workLocation,
        workingHours: role.workingHours,
        ctc: ctcText(role.ctcMin, role.ctcMax),
        roleSummary: role.roleSummary,
        responsibilities: role.responsibilities,
        requirements: role.requirements,
        jdFileUrl: role.jdFileUrl,
    };
}

export function briefEmailHtml(b: ReturnType<typeof briefOf>, acceptUrl: string): string {
    const row = (k: string, v?: string | null) => v ? `<tr><td style="padding:7px 0;color:#6b7280;width:38%;vertical-align:top;font-size:13px;">${k}</td><td style="padding:7px 0;font-weight:600;color:#1f2937;font-size:14px;">${esc(v)}</td></tr>` : "";
    const block = (h: string, v?: string | null) => v ? `<h3 style="margin:20px 0 6px 0;font-size:15px;color:#1a448c;">${h}</h3><div style="font-size:14px;color:#374151;">${para(v)}</div>` : "";
    const kind = b.hiringType === "INTERN" ? `Internship${b.contractMonths ? `, ${b.contractMonths} months` : ""}` : b.hiringType === "APPRENTICE" ? `Apprenticeship${b.contractMonths ? `, ${b.contractMonths} months` : ""}` : b.hiringType === "JUNIOR" ? `Junior role${b.probationMonths ? `, ${b.probationMonths} months probation then permanent` : ""}` : null;
    return `
<h2 style="margin:0 0 4px 0;font-size:22px;color:#1a448c;">${esc(b.title)}</h2>
<p style="margin:0 0 14px 0;color:#6b7280;font-size:13px;">${esc(b.company)}${b.department ? " · " + esc(b.department) : ""}</p>
<p>Dear ${esc(b.candidateName)}, thank you for your interest. Before we ask you to fill our application form, here are the details of the role and the tentative pay, so you can decide whether it suits you.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:14px 0;border-top:1px solid #e3e8f2;border-bottom:1px solid #e3e8f2;">
${row("Tentative CTC", b.ctc)}${row("Kind of role", kind)}${row("Work mode", b.workMode)}${row("Place of work", b.workLocation)}${row("Working hours", b.workingHours)}
</table>
${block("About the role", b.roleSummary)}${block("Roles and responsibilities", b.responsibilities)}${block("What we are looking for", b.requirements)}
${b.jdFileUrl ? `<p style="margin-top:16px;"><a href="${esc(b.jdFileUrl)}" style="color:#1a448c;">Download the full job description</a></p>` : ""}
<p style="margin-top:16px;font-size:14px;">Learn more about us: <a href="${esc(b.website)}" style="color:#1a448c;">${esc(b.website.replace(/^https?:\/\//, ""))}</a></p>
<div style="margin:26px 0 8px 0;padding:16px;background:#f6f8fc;border-radius:10px;text-align:center;">
<p style="margin:0 0 12px 0;font-size:14px;">If the role and the pay range suit you, please confirm. We will then send you the application form.</p>
<a href="${acceptUrl}" style="background:#1a448c;color:#ffffff;padding:12px 26px;border-radius:8px;text-decoration:none;font-weight:600;display:inline-block;">View and respond</a>
</div>`;
}

/** POST /api/recruitment/candidates/:id/role-brief - HR sends the role details and tentative CTC. */
export const sendRoleBrief = async (req: AuthRequest, res: Response) => {
    try {
        const candidate = await db(req).recruitmentCandidate.findUnique({ where: { id: String(req.params.id) }, include: { role: true } });
        if (!candidate) return res.status(404).json({ success: false, error: "Candidate not found" });
        const role = candidate.role;
        if (!role) return res.status(400).json({ success: false, error: "Add this candidate to a role first. The role holds the details that are sent." });
        if (!role.ctcMin && !role.ctcMax) return res.status(400).json({ success: false, error: "Add the tentative CTC to the role first (open the role and fill the role details)." });
        if (!role.workMode) return res.status(400).json({ success: false, error: "Add the work mode (on site, hybrid or off site) to the role first." });
        const token = candidate.briefToken ?? crypto.randomBytes(24).toString("hex");
        const url = `${origin(req)}/role-brief?token=${token}`;
        const brief = briefOf(role, candidate.name);
        const emailed = await sendEmail({
            to: candidate.email, subject: `${role.title} at ${companyName} - role details and tentative pay`,
            html: briefEmailHtml(brief, url), purpose: "recruitment", department: "HR",
        });
        const updated = await db(req).recruitmentCandidate.update({
            where: { id: candidate.id },
            data: { briefToken: token, briefSentAt: new Date(), briefAcceptedAt: null, briefDeclinedAt: null },
            include: { rounds: { orderBy: { roundNumber: "asc" } }, submissions: { orderBy: { sentAt: "desc" } }, notesLog: { orderBy: { createdAt: "desc" } } },
        });
        return res.json({ success: true, candidate: updated, emailed, url });
    } catch (e: any) {
        console.error("[Recruitment] sendRoleBrief error:", e);
        return res.status(500).json({ success: false, error: "We couldn't send the role details just now. Please try again." });
    }
};

/** GET /api/public/role-brief/:token */
export const getRoleBrief = async (req: Request, res: Response) => {
    const c = await prisma.recruitmentCandidate.findUnique({ where: { briefToken: String(req.params.token) }, include: { role: true } });
    if (!c || !c.role) return res.status(404).json({ success: false, error: "This link is not valid." });
    return res.json({ success: true, brief: briefOf(c.role, c.name), status: c.briefAcceptedAt ? "ACCEPTED" : c.briefDeclinedAt ? "DECLINED" : "WAITING" });
};

/** POST /api/public/role-brief/:token  { decision: "accept" | "decline" } */
export const answerRoleBrief = async (req: Request, res: Response) => {
    try {
        const c = await prisma.recruitmentCandidate.findUnique({ where: { briefToken: String(req.params.token) }, include: { role: true } });
        if (!c) return res.status(404).json({ success: false, error: "This link is not valid." });
        const accept = String(req.body?.decision) === "accept";
        if (!accept && String(req.body?.decision) !== "decline") return res.status(400).json({ success: false, error: "Choose accept or decline." });
        await prisma.recruitmentCandidate.update({
            where: { id: c.id },
            data: accept ? { briefAcceptedAt: new Date(), briefDeclinedAt: null } : { briefDeclinedAt: new Date(), briefAcceptedAt: null },
        });
        if (c.createdBy) {
            await NotificationService.send({
                recipientEmployeeId: c.createdBy, type: "recruitment_brief_answer",
                title: `${c.name} ${accept ? "accepted" : "declined"} the role details`,
                body: accept ? `${c.name} is fine with the role and pay range for ${c.positionTitle}. You can now send the application form.` : `${c.name} is not interested in ${c.positionTitle} at the stated pay.`,
                relatedEntityType: "RecruitmentCandidate", relatedEntityId: c.id, requiresAction: accept, dedupeKey: `brief_answer:${c.id}:${Date.now()}`,
            }).catch(() => undefined);
        }
        return res.json({ success: true });
    } catch {
        return res.status(500).json({ success: false, error: "We couldn't save your answer just now. Please try again." });
    }
};
