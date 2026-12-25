import { companyName } from "../config/companyName";
import { issueLetter, LETTER_SERIES } from "./letterNumber.service";
import crypto from "crypto";
import prisma from "../prisma/client";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";
import { sendEmail } from "./mailService";
import { deliverableAddress } from "./accountAccess.service";
import { AuditService } from "./audit.service";
import { AutoTasks } from "./autoTasks.service";
import { NotificationService } from "./notification.service";

/** Every HR user's EMPNO, for fan-out notifications. */
async function hrEmpnos(): Promise<string[]> {
    const hr = await usersHolding("recruitment", "edit");
    return [...new Set(hr.map((u) => u.employee_id).filter(Boolean))];
}

// The offer -> acceptance -> onboarding -> agreement -> CEO sign -> candidate
// sign -> Employee master + login pipeline. Public (candidate-facing) steps
// run on the bypass client, matched by an opaque token; the token is the
// only credential, exactly like the recruitment / vendor token forms.

export const token = () => crypto.randomBytes(24).toString("hex");
const origin = (req: { get(h: string): string | undefined }) =>
    req.get("origin") || process.env.CLIENT_URL || "http://localhost:5173";

function emailShell(title: string, intro: string, buttonLabel: string, url: string) {
    return `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#111827">
      <h2 style="color:#010073">{{ORGANIZATION_NAME}}</h2>
      <p>${intro}</p>
      <p style="margin:24px 0">
        <a href="${url}" style="background:#010073;color:#fff;padding:12px 22px;border-radius:8px;text-decoration:none">${buttonLabel}</a>
      </p>
      <p style="font-size:12px;color:#6b7280">If the button does not work, paste this link into your browser:<br>${url}</p>
      <p style="font-size:12px;color:#6b7280">Subject: ${title}</p>
    </div>`;
}

export class HiringPipeline {
    /** HR extends an offer to a recruitment candidate. */
    static async sendOffer(
        req: { get(h: string): string | undefined; user?: { id?: number } },
        candidateId: string,
        terms: { annualCtc: string; joiningDate: string; designation?: string; department?: string; offerLetterNumber?: string },
    ) {
        const candidate = await prisma.recruitmentCandidate.findUnique({ where: { id: candidateId } });
        if (!candidate) throw new Error("Candidate not found");
        // The salary in an offer is the one finance confirmed, never a figure typed here.
        const fixed = await prisma.salaryProposal.findFirst({ where: { candidateId, kind: "NEW_HIRE", status: "FIXED" }, orderBy: { financeAt: "desc" } });
        if (!fixed || !fixed.financeAmount) throw new Error("The salary for this candidate has not been approved yet. Start the salary approval first; the offer can go once finance confirms it.");
        terms = { ...terms, annualCtc: String(fixed.financeAmount) };
        if (!terms.offerLetterNumber) {
            const existing = await prisma.hrLetter.findFirst({ where: { candidateId, series: "OFFER" }, orderBy: { issuedAt: "desc" } });
            const issued = existing ?? await issueLetter({ series: LETTER_SERIES.OFFER, subjectName: candidate.name, candidateId, details: { annualCtc: fixed.financeAmount } });
            terms = { ...terms, offerLetterNumber: issued.letterNo };
        }

        const acceptToken = token();
        const offer = await prisma.offerLetter.create({
            data: {
                candidate_name: candidate.name,
                candidate_email: candidate.email,
                department: terms.department || candidate.department || "",
                designation: terms.designation || candidate.positionTitle,
                annual_ctc: String(terms.annualCtc),
                joining_date: terms.joiningDate,
                offer_letter_number: terms.offerLetterNumber || null,
                acceptance_token: acceptToken,
                recruitment_candidate_id: candidate.id,
            },
        });
        await prisma.recruitmentCandidate.update({
            where: { id: candidate.id },
            data: { stage: "Offer", offeredCtc: String(terms.annualCtc) },
        });

        const url = `${origin(req)}/offer/${acceptToken}`;
        const emailed = await sendEmail({
            to: candidate.email,
            subject: `{{ORGANIZATION_NAME}} - Offer of Employment`,
            html: emailShell(
                "Offer of Employment",
                `Dear ${candidate.name}, we are pleased to extend an offer for the role of <strong>${offer.designation}</strong> at {{ORGANIZATION_NAME}}. Please review and accept the offer letter using the secure link below.`,
                "Review and accept the offer",
                url,
            ),
            department: "HR",
            purpose: "recruitment",
        }).catch(() => false);

        await AuditService.logAction({
            userId: req.user?.id, action: "Sent Offer Letter", moduleName: "HiringPipeline",
            recordId: String(offer.id), newValue: { candidateId, terms },
        });
        return { offer, acceptUrl: url, emailed };
    }

    /** Candidate accepts the offer (public, token). Creates the onboarding row. */
    static async acceptOffer(acceptToken: string, name: string, ip?: string) {
        const offer = await prisma.offerLetter.findUnique({ where: { acceptance_token: acceptToken } });
        if (!offer) throw new Error("This offer link is not valid.");
        if (offer.accepted_at) return { offer, alreadyAccepted: true };

        const onboardingId = `cand_${crypto.randomBytes(16).toString("hex")}`;
        await prisma.onboardingSubmission.create({
            data: {
                id: onboardingId,
                name: offer.candidate_name,
                email: offer.candidate_email,
                department: offer.department,
                formData: { offerAccepted: true, designation: offer.designation, dateOfJoining: offer.joining_date },
                status: "Pending",
            },
        });
        const updated = await prisma.offerLetter.update({
            where: { id: offer.id },
            data: { accepted_at: new Date(), acceptance_name: name, acceptance_ip: ip ?? null, onboarding_id: onboardingId },
        });
        if (offer.recruitment_candidate_id) {
            await prisma.recruitmentCandidate.update({
                where: { id: offer.recruitment_candidate_id },
                data: { stage: "Onboarding", onboardingCandidateId: onboardingId },
            }).catch((e) => console.error("[acceptOffer] candidate stage update failed", offer.recruitment_candidate_id, e));
        }
        await AuditService.logAction({
            action: "Offer Accepted", moduleName: "HiringPipeline", recordId: String(offer.id),
            newValue: { candidate: offer.candidate_name, department: offer.department, signatureName: name, ip, at: new Date().toISOString() },
        });

        // Tell HR. Without this the offer just flips to accepted in the DB and
        // nobody knows to start onboarding.
        try {
            for (const empno of await hrEmpnos()) {
                await NotificationService.send({
                    recipientEmployeeId: empno,
                    type: "offer_accepted",
                    title: `${offer.candidate_name} accepted the offer`,
                    body: `${offer.candidate_name} (${offer.designation}, ${offer.department}) signed the offer letter as "${name}". Start their onboarding from the Onboarding page.`,
                    relatedEntityType: "OfferLetter",
                    relatedEntityId: String(offer.id),
                    severity: "info",
                    requiresAction: true,
                    dedupeKey: `offer-accepted:${offer.id}`,
                });
            }
        } catch (e) {
            console.error("[acceptOffer] HR notification failed", offer.id, e);
        }

        return { offer: updated, onboardingId };
    }

    /** HR clicks "Start onboarding" - email the full package links. */
    static async startOnboarding(
        req: { get(h: string): string | undefined; user?: { id?: number } },
        onboardingId: string,
    ) {
        const sub = await prisma.onboardingSubmission.findUnique({ where: { id: onboardingId } });
        if (!sub) throw new Error("We couldn't find onboarding record. It may have been moved or removed.");
        const base = origin(req);
        const links = {
            portal: `${base}/candidate-portal?candidateId=${onboardingId}`,
            esi: `${base}/esi-form?candidateId=${onboardingId}`,
            epf: `${base}/epf-form?candidateId=${onboardingId}`,
            nomination: `${base}/nomination-form?candidateId=${onboardingId}`,
        };
        const emailed = await sendEmail({
            to: sub.email,
            subject: `${companyName} - Complete your onboarding`,
            html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#111827">
        <h2 style="color:#010073">{{ORGANIZATION_NAME}}</h2>
        <p>Dear ${sub.name}, welcome aboard. Please complete your onboarding forms using the links below.</p>
        <p style="margin:20px 0"><a href="${links.portal}" style="background:#010073;color:#fff;padding:12px 22px;border-radius:8px;text-decoration:none">Open the onboarding portal</a></p>
        <p style="font-size:13px">Individual forms: <a href="${links.esi}">ESI</a> &middot; <a href="${links.epf}">EPF</a> &middot; <a href="${links.nomination}">Nomination</a></p>
      </div>`,
            department: "HR",
            purpose: "recruitment",
        }).catch(() => false);
        await prisma.onboardingSubmission.update({
            where: { id: onboardingId },
            data: { formData: { ...(sub.formData as object), onboardingStartedAt: new Date().toISOString() } },
        });
        await AuditService.logAction({
            userId: req.user?.id, action: "Started Onboarding", moduleName: "HiringPipeline", recordId: onboardingId,
        });
        return { links, emailed };
    }

    // ── Employment agreement ────────────────────────────────────────────

    /** HR approves the onboarding forms and routes the agreement to the CEO. */
    static async createAgreement(
        req: { get(h: string): string | undefined; user?: { id?: number; email?: string; employee_id?: string } },
        input: {
            onboardingId: string;
            empNo: string;
            systemRole?: string;
            loginEmail?: string;
            department?: string;
            designation?: string;
            joiningDate?: string;
        },
    ) {
        const sub = await prisma.onboardingSubmission.findUnique({ where: { id: input.onboardingId } });
        if (!sub) throw new Error("We couldn't find onboarding record. It may have been moved or removed.");
        const existing = await prisma.agreement.findFirst({ where: { onboardingId: input.onboardingId, status: { not: "Cancelled" } } });
        if (existing) return { agreement: existing, alreadyExists: true };

        const form = (sub.formData as Record<string, unknown>) || {};
        const agreement = await prisma.agreement.create({
            data: {
                onboardingId: input.onboardingId,
                candidateName: sub.name,
                candidateEmail: sub.email,
                department: input.department || (form.department as string) || sub.department || null,
                designation: input.designation || (form.designation as string) || null,
                joiningDate: input.joiningDate || (form.dateOfJoining as string) || null,
                status: "HrApproved",
                hrApprovedBy: req.user?.employee_id || req.user?.email || null,
                hrApprovedAt: new Date(),
                // registration intent, applied once both signatures land
                companyData: {
                    empNo: input.empNo,
                    systemRole: input.systemRole || null,
                    loginEmail: input.loginEmail || null,
                },
            },
        });

        // notify the CEO(s)
        const ceos = await prisma.user.findMany({ where: { is_ceo: true }, select: { email: true, employee_id: true } });
        const base = origin(req);
        for (const ceo of ceos) {
            const to = await deliverableAddress(ceo);
            if (!to) continue; // they still get the task in the app
            await sendEmail({
                to,
                subject: "{{ORGANIZATION_NAME}} - Employment agreement awaiting your signature",
                html: emailShell(
                    "Agreement awaiting signature",
                    `An employment agreement for <strong>${sub.name}</strong> (${agreement.designation || "role"}) has been approved by HR and needs your signature.`,
                    "Open the agreements queue",
                    `${base}/hrms/agreements`,
                ),
                department: "HR",
                purpose: "recruitment",
            }).catch(() => {});
        }
        await AutoTasks.onAgreementNeedsCeo({ id: agreement.id, candidateName: sub.name }).catch(() => {});
        await AuditService.logAction({
            userId: req.user?.id, action: "Agreement Routed to CEO", moduleName: "HiringPipeline", recordId: agreement.id,
        });
        return { agreement };
    }

    /** CEO signs. Mints the candidate signing token and emails them. */
    static async ceoSign(
        req: { get(h: string): string | undefined; user?: { id?: number; employee_id?: string } },
        agreementId: string,
        signatureName: string,
    ) {
        const signer = req.user?.employee_id
            ? await prisma.user.findUnique({ where: { organizationId_employee_id: { organizationId: DEFAULT_ORG_ID, employee_id: req.user.employee_id } }, select: { is_ceo: true } })
            : null;
        if (!signer?.is_ceo) throw new Error("Sign employment agreements is done by the CEO. Please ask them if you need a hand.");

        const a = await prisma.agreement.findUnique({ where: { id: agreementId } });
        if (!a) throw new Error("We couldn't find agreement. It may have been moved or removed.");
        if (a.status !== "HrApproved") throw new Error(`Agreement is ${a.status}, not awaiting CEO signature.`);

        const candidateToken = token();
        const updated = await prisma.agreement.update({
            where: { id: a.id },
            data: {
                status: "CeoSigned",
                ceoSignedBy: req.user?.employee_id || null,
                ceoSignatureName: signatureName,
                ceoSignedAt: new Date(),
                candidateToken,
            },
        });
        const url = `${origin(req)}/agreement/${candidateToken}`;
        await sendEmail({
            to: a.candidateEmail,
            subject: "{{ORGANIZATION_NAME}} - Your employment agreement is ready to sign",
            html: emailShell(
                "Employment agreement",
                `Dear ${a.candidateName}, your employment agreement has been signed by the CEO and is ready for your signature.`,
                "Review and sign the agreement",
                url,
            ),
            department: "HR",
            purpose: "recruitment",
        }).catch(() => {});
        await AutoTasks.onAgreementSignedByCeo(a.id).catch(() => {});
        await AuditService.logAction({
            userId: req.user?.id, action: "Agreement Signed by CEO", moduleName: "HiringPipeline", recordId: a.id,
            newValue: { signatureName, at: new Date().toISOString() },
        });
        return { agreement: updated, signUrl: url };
    }

    /** Candidate signs (public, token). Marks the agreement ready to register. */
    static async candidateSign(candidateToken: string, name: string, ip?: string) {
        const a = await prisma.agreement.findUnique({ where: { candidateToken } });
        if (!a) throw new Error("This agreement link is not valid.");
        if (a.candidateSignedAt) return { agreement: a, alreadySigned: true };
        if (a.status !== "CeoSigned") throw new Error("This agreement is not ready for your signature yet.");

        const updated = await prisma.agreement.update({
            where: { id: a.id },
            data: {
                status: "CandidateSigned",
                candidateSignatureName: name,
                candidateSignatureIp: ip ?? null,
                candidateSignedAt: new Date(),
            },
        });
        await AuditService.logAction({
            action: "Agreement Signed by Candidate", moduleName: "HiringPipeline", recordId: a.id,
            newValue: { signatureName: name, ip, at: new Date().toISOString() },
        });
        return { agreement: updated };
    }

    static async listAgreements(db: typeof prisma, status?: string) {
        return db.agreement.findMany({
            where: status ? { status } : {},
            orderBy: { updatedAt: "desc" },
        });
    }

    static async submitNominationForm(candidateId: string, form: Record<string, unknown>) {
        return prisma.recruitmentFormSubmission.updateMany({
            where: { candidateId, formType: "nomination_form" },
            data: { formData: form as any, submittedAt: new Date(), status: "Submitted" },
        });
    }
}

import { registerQuickDecider } from "./notificationActions";
import { usersHolding } from "../utils/areaAccess";

registerQuickDecider("recruitment_final_approval", async (entityId, ctx) => {
    const candidate = await prisma.recruitmentCandidate.findUnique({ where: { id: entityId } });
    if (!candidate) throw new Error("Candidate not found.");
    if (candidate.finalApprovalStatus && candidate.finalApprovalStatus !== "Pending") {
        throw new Error("This candidate has already been decided.");
    }
    
    // We only want the requested approver to decide this.
    if (candidate.finalApprovalEmpno !== ctx.empno) {
        throw new Error("You are not the designated approver for this candidate.");
    }

    const updated = await prisma.recruitmentCandidate.update({
        where: { id: entityId },
        data: { finalApprovalStatus: ctx.decision === "APPROVED" ? "Approved" : "Rejected", finalApprovalAt: new Date() },
    });

    if (updated.createdBy) {
        const { NotificationService } = await import("./notification.service");
        await NotificationService.send({
            recipientEmployeeId: updated.createdBy,
            type: "general",
            title: `Final Approval: ${updated.finalApprovalStatus}`,
            body: `The final approval for ${updated.name} has been marked as ${updated.finalApprovalStatus} by ${ctx.empno}.`,
            severity: updated.finalApprovalStatus === "Approved" ? "info" : "critical",
            dedupeKey: `final_approval_decided:${updated.id}:${Date.now()}`,
        });
    }
});

