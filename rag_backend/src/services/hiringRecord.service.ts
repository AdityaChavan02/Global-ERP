import fs from "node:fs";
import prisma from "../prisma/client";
import { joiningFile } from "../config/supabase-storage";
import { openFile } from "../config/fileVault";

/** What hiring already knows about a person, used only for the blanks the joining form left. */
export interface Known {
    offer?: { designation?: string | null; department?: string | null; joining_date?: string | null; annual_ctc?: string | null } | null;
    agreement?: { designation?: string | null; department?: string | null; joiningDate?: string | null } | null;
    candidate?: { positionTitle?: string | null; department?: string | null; phone?: string | null } | null;
    role?: { hiringType?: string | null; probationMonths?: number | null } | null;
}

const day = (v: unknown) => (/^\d{4}-\d{2}-\d{2}/.test(String(v ?? "")) ? String(v).slice(0, 10) : "");

export function fillFromHiring(form: Record<string, any>, { offer, agreement, candidate, role }: Known): Record<string, any> {
    const out = { ...form };
    const put = (key: string, ...values: unknown[]) => {
        const v = values.find((x) => String(x ?? "").trim());
        if (!String(out[key] ?? "").trim() && v !== undefined) out[key] = v;
    };
    put("designation", agreement?.designation, offer?.designation, candidate?.positionTitle);
    put("department", agreement?.department, offer?.department, candidate?.department);
    put("dateOfJoining", day(agreement?.joiningDate), day(offer?.joining_date));
    if (!out.annualCTC && !out.ctc) put("ctcPA", offer?.annual_ctc);
    put("presentMobile", candidate?.phone);
    put("employmentType", role?.hiringType === "INTERN" ? "INTERN" : role?.hiringType === "PERMANENT" ? "PERMANENT" : "");
    const kind = out.employmentType || "PROBATION";
    if (kind === "PROBATION" && !out.probationEndDate && role?.probationMonths && day(out.dateOfJoining)) {
        const end = new Date(`${day(out.dateOfJoining)}T00:00:00Z`);
        end.setUTCMonth(end.getUTCMonth() + role.probationMonths);
        out.probationEndDate = end.toISOString().slice(0, 10);
    }
    return out;
}

export async function knownAboutHire(submissionId: string): Promise<Known> {
    const [offer, agreement, candidate] = await Promise.all([
        prisma.offerLetter.findFirst({ where: { onboarding_id: submissionId } }),
        prisma.agreement.findFirst({ where: { onboardingId: submissionId, status: { not: "Cancelled" } } }),
        prisma.recruitmentCandidate.findFirst({ where: { onboardingCandidateId: submissionId }, include: { role: true } }),
    ]);
    return { offer, agreement, candidate, role: candidate?.role };
}

const JOINING_DOCUMENTS = [["aadharUrl", "AADHAAR_CARD", "Aadhaar"], ["panUrl", "PAN_CARD", "PAN"], ["cancelledCheckUrl", "BANK_DOCUMENT", "Cancelled cheque"]] as const;

/** The files the candidate sent while joining go into their own document record, so nobody uploads them again. */
export async function addJoiningDocuments(employeeId: string, submissionId: string, documents: Record<string, unknown> | null | undefined) {
    let added = 0;
    for (const [key, documentType, label] of JOINING_DOCUMENTS) {
        // The address came from the candidate, so only a file in this candidate's own folder is accepted.
        const file = joiningFile(String(documents?.[key] ?? ""), submissionId);
        if (!file || !fs.existsSync(file.absPath)) continue;
        const ext = (/\.(pdf|png|jpe?g|webp)$/i.exec(file.storagePath)?.[1] ?? "").toLowerCase();
        await prisma.employeeDocument.create({
            data: {
                employeeId, documentType,
                filename: `${label}${ext ? `.${ext}` : ""}`,
                storagePath: file.storagePath, downloadURL: file.downloadURL,
                size: openFile(fs.readFileSync(file.absPath)).length,
                mimeType: ext === "pdf" ? "application/pdf" : ext ? `image/${ext === "jpg" ? "jpeg" : ext}` : "application/octet-stream",
                reason: "Sent while joining",
            },
        });
        added++;
    }
    return added;
}
