import { protect } from "../prisma/fieldCrypto";
import { Request, Response } from "express";
import { PrismaClient } from "@prisma/client";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";
import { AuditService } from "../services/audit.service";
import { validateNomineeSharesSum100 } from "../utils/nomineeShareValidation";

const prisma = protect(new PrismaClient());

const generateExportVendorId = () => {
    const timestamp = Date.now().toString(36).toUpperCase();
    const random = Math.random().toString(36).substring(2, 8).toUpperCase();
    return `EVND-${timestamp}-${random}`;
};

const buildRegistrationData = (submission: any) => ({
    companyProfile: submission.companyProfile || {},
    bankDetails: submission.bankDetails || {},
    serviceCapabilities: submission.serviceCapabilities || {},
    experience: Array.isArray(submission.experience) ? submission.experience : [],
    financial: Array.isArray(submission.financial) ? submission.financial : [],
    personnel: Array.isArray(submission.personnel) ? submission.personnel : [],
    compliance: submission.compliance || {},
    sourceInquiryId: submission.sourceInquiryId || null,
    revisionCount: submission.revisionCount || 0,
});

const extractLogisticsModes = (serviceCapabilities: any) => {
    const modes = Array.isArray(serviceCapabilities?.logisticsModes) ? serviceCapabilities.logisticsModes : [];
    return modes
        .map((mode: any) => String(mode || "").trim())
        .filter(Boolean)
        .filter((mode: string, index: number, arr: string[]) => arr.indexOf(mode) === index);
};

// ONBOARDING FORMS
export const submitOnboardingForm = async (req: Request, res: Response) => {
    try {
        const { candidateId, name, email, department, formData } = req.body;
        if (!candidateId || typeof candidateId !== 'string' || candidateId.trim() === '') {
            return res.status(400).json({ success: false, message: 'Please add employee number (candidateId).' });
        }
        // Allow creating onboarding submissions for candidateIds that are
        // not yet present in the master `employee` table. The candidate portal
        // uses arbitrary candidate IDs (e.g. cand_123) before an admin promotes
        // them to a master employee record. Requiring an existing employee
        // prevented candidate creation from the portal.
        const submission = await prisma.onboardingSubmission.upsert({
            where: { id: candidateId },
            update: { name, email, department: department || "", formData, status: "Pending" },
            create: { id: candidateId, name, email, department: department || "", formData, status: "Pending" },
        });
        return res.status(201).json({ success: true, data: submission });
    } catch (error) {
        console.error("Error submitting onboarding form:", error);
        return res.status(500).json({ success: false, message: "We couldn't submit onboarding form just now. Please try again." });
    }
};

export const getOnboardingSubmission = async (req: Request, res: Response) => {
    try {
        const { candidateId } = req.params as { candidateId: string };
        const submission = await prisma.onboardingSubmission.findUnique({ where: { id: candidateId } });
        return submission ? res.status(200).json({ success: true, data: submission }) : res.status(404).json({ success: false });
    } catch (error) {
        return res.status(500).json({ success: false });
    }
};

export const getAllOnboardingSubmissions = async (req: Request, res: Response) => {
    try {
        const { search, limit, offset } = req.query as { search?: string; limit?: string; offset?: string };

        const take = Math.max(1, Math.min(100, parseInt(limit || "20", 10)));
        const skip = Math.max(0, parseInt(offset || "0", 10));

        const where = search
            ? {
                OR: [
                    { id: { contains: search, mode: 'insensitive' as any } },
                    { name: { contains: search, mode: 'insensitive' as any } },
                    { email: { contains: search, mode: 'insensitive' as any } },
                ],
            }
            : undefined;

        const [total, submissions] = await Promise.all([
            prisma.onboardingSubmission.count({ where }),
            prisma.onboardingSubmission.findMany({ where, orderBy: { submittedAt: "desc" }, skip, take }),
        ]);

        return res.status(200).json({ success: true, data: submissions, total });
    } catch (error) {
        return res.status(500).json({ success: false });
    }
};

export const updateOnboardingSubmissionStatus = async (req: Request, res: Response) => {
    try {
        const { candidateId } = req.params as { candidateId: string };
        const { status } = req.body;
        const updated = await prisma.onboardingSubmission.update({ where: { id: candidateId }, data: { status } });
        return res.status(200).json({ success: true, data: updated });
    } catch (error) {
        return res.status(500).json({ success: false });
    }
};

export const uploadCandidateDocuments = async (req: Request, res: Response) => {
    try {
        const { candidateId } = req.params as { candidateId: string };
        const { documents } = req.body;
        
        if (!candidateId || !documents) {
            return res.status(400).json({ success: false, message: 'candidateId and documents are required' });
        }

        const existingSubmission = await prisma.onboardingSubmission.findUnique({ where: { id: candidateId } });
        if (!existingSubmission) {
            return res.status(404).json({ success: false, message: 'We couldn\'t find onboarding submission. It may have been moved or removed.' });
        }

        const currentFormData: any = existingSubmission.formData || {};
        const updatedFormData = {
            ...currentFormData,
            documents: documents
        };

        const updated = await prisma.onboardingSubmission.update({
            where: { id: candidateId },
            data: { formData: updatedFormData }
        });

        return res.status(200).json({ success: true, data: updated });
    } catch (error) {
        console.error("Error uploading candidate documents:", error);
        return res.status(500).json({ success: false, message: "We couldn't upload candidate documents just now. Please try again." });
    }
};

// ESI FORMS
export const submitESIForm = async (req: Request, res: Response) => {
    try {
        const { candidateId, name, email, formData } = req.body;
        const existing = await prisma.eSISubmission.findFirst({ where: { candidateId } });
        let submission;
        if (existing) {
            submission = await prisma.eSISubmission.update({
                where: { id: existing.id },
                data: { name, email, formData, status: "Pending" }
            });
        } else {
            submission = await prisma.eSISubmission.create({
                data: { candidateId, name, email, formData, status: "Pending" },
            });
        }
        return res.status(201).json({ success: true, data: submission });
    } catch (error) {
        return res.status(500).json({ success: false });
    }
};

export const getESISubmission = async (req: Request, res: Response) => {
    try {
        const { candidateId } = req.params as { candidateId: string };
        const submission = await prisma.eSISubmission.findFirst({ where: { candidateId } });
        return submission ? res.status(200).json({ success: true, data: submission }) : res.status(404).json({ success: false });
    } catch (error) {
        return res.status(500).json({ success: false });
    }
};

export const getAllESISubmissions = async (req: Request, res: Response) => {
    try {
        const submissions = await prisma.eSISubmission.findMany({ orderBy: { submittedAt: "desc" } });
        return res.status(200).json({ success: true, data: submissions });
    } catch (error) {
        return res.status(500).json({ success: false });
    }
};

export const updateESISubmissionStatus = async (req: Request, res: Response) => {
    try {
        const { submissionId } = req.params as { submissionId: string };
        const { status } = req.body;
        const updated = await prisma.eSISubmission.update({ where: { id: submissionId }, data: { status } });
        return res.status(200).json({ success: true, data: updated });
    } catch (error) {
        return res.status(500).json({ success: false });
    }
};

// EPF FORMS
export const submitEPFForm = async (req: Request, res: Response) => {
    try {
        const { candidateId, name, email, formData } = req.body;
        const existing = await prisma.ePFSubmission.findFirst({ where: { candidateId } });
        let submission;
        if (existing) {
            submission = await prisma.ePFSubmission.update({
                where: { id: existing.id },
                data: { name, email, formData, status: "Pending" }
            });
        } else {
            submission = await prisma.ePFSubmission.create({
                data: { candidateId, name, email, formData, status: "Pending" },
            });
        }
        return res.status(201).json({ success: true, data: submission });
    } catch (error) {
        return res.status(500).json({ success: false });
    }
};

export const getEPFSubmission = async (req: Request, res: Response) => {
    try {
        const { candidateId } = req.params as { candidateId: string };
        const submission = await prisma.ePFSubmission.findFirst({ where: { candidateId } });
        return submission ? res.status(200).json({ success: true, data: submission }) : res.status(404).json({ success: false });
    } catch (error) {
        return res.status(500).json({ success: false });
    }
};

export const getAllEPFSubmissions = async (req: Request, res: Response) => {
    try {
        const submissions = await prisma.ePFSubmission.findMany({ orderBy: { submittedAt: "desc" } });
        return res.status(200).json({ success: true, data: submissions });
    } catch (error) {
        return res.status(500).json({ success: false });
    }
};

export const updateEPFSubmissionStatus = async (req: Request, res: Response) => {
    try {
        const { submissionId } = req.params as { submissionId: string };
        const { status } = req.body;
        const updated = await prisma.ePFSubmission.update({ where: { id: submissionId }, data: { status } });
        return res.status(200).json({ success: true, data: updated });
    } catch (error) {
        return res.status(500).json({ success: false });
    }
};

// NOMINATION FORMS
export const submitNominationForm = async (req: Request, res: Response) => {
    try {
        const { candidateId, name, email, formData } = req.body;

        const shareCheck = validateNomineeSharesSum100(formData?.epfNominees);
        if (!shareCheck.valid) {
            return res.status(400).json({ success: false, message: shareCheck.message });
        }

        const existing = await prisma.nominationSubmission.findFirst({ where: { candidateId } });
        let submission;
        if (existing) {
            submission = await prisma.nominationSubmission.update({
                where: { id: existing.id },
                data: { name, email, formData, status: "Pending" }
            });
        } else {
            submission = await prisma.nominationSubmission.create({
                data: { candidateId, name, email, formData, status: "Pending" },
            });
        }
        return res.status(201).json({ success: true, data: submission });
    } catch (error) {
        return res.status(500).json({ success: false });
    }
};

export const getNominationSubmission = async (req: Request, res: Response) => {
    try {
        const { candidateId } = req.params as { candidateId: string };
        const submission = await prisma.nominationSubmission.findFirst({ where: { candidateId } });
        return submission ? res.status(200).json({ success: true, data: submission }) : res.status(404).json({ success: false });
    } catch (error) {
        return res.status(500).json({ success: false });
    }
};

export const getAllNominationSubmissions = async (req: Request, res: Response) => {
    try {
        const submissions = await prisma.nominationSubmission.findMany({ orderBy: { submittedAt: "desc" } });
        return res.status(200).json({ success: true, data: submissions });
    } catch (error) {
        return res.status(500).json({ success: false });
    }
};

export const updateNominationSubmissionStatus = async (req: Request, res: Response) => {
    try {
        const { submissionId } = req.params as { submissionId: string };
        const { status } = req.body;
        const updated = await prisma.nominationSubmission.update({ where: { id: submissionId }, data: { status } });
        return res.status(200).json({ success: true, data: updated });
    } catch (error) {
        return res.status(500).json({ success: false });
    }
};

// STORE THE COMPANY-FORMAT PDF ON A SUBMISSION (F9)
// The rendered form is captured client-side and uploaded through the generic
// storage endpoint; this just links the resulting URL to the submission so HR
// and the candidate can download the exact filed copy later.
export const setFormPdfUrl = async (req: Request, res: Response) => {
    try {
        const { formType, candidateId } = req.params as { formType: string; candidateId: string };
        const { pdfUrl } = req.body as { pdfUrl?: string };

        if (!pdfUrl || typeof pdfUrl !== "string" || pdfUrl.trim() === "") {
            return res.status(400).json({ success: false, message: "pdfUrl is required" });
        }

        let updated;
        if (formType === "esi") {
            const existing = await prisma.eSISubmission.findFirst({ where: { candidateId } });
            if (!existing) return res.status(404).json({ success: false, message: "Submission not found" });
            updated = await prisma.eSISubmission.update({ where: { id: existing.id }, data: { pdfUrl } });
        } else if (formType === "epf") {
            const existing = await prisma.ePFSubmission.findFirst({ where: { candidateId } });
            if (!existing) return res.status(404).json({ success: false, message: "Submission not found" });
            updated = await prisma.ePFSubmission.update({ where: { id: existing.id }, data: { pdfUrl } });
        } else if (formType === "nomination") {
            const existing = await prisma.nominationSubmission.findFirst({ where: { candidateId } });
            if (!existing) return res.status(404).json({ success: false, message: "Submission not found" });
            updated = await prisma.nominationSubmission.update({ where: { id: existing.id }, data: { pdfUrl } });
        } else {
            return res.status(400).json({ success: false, message: "Unknown form type" });
        }

        return res.status(200).json({ success: true, data: updated });
    } catch (error) {
        console.error("Error storing form PDF url:", error);
        return res.status(500).json({ success: false });
    }
};

// GET ALL FOR CANDIDATE
export const getCandidateAllSubmissions = async (req: Request, res: Response) => {
    try {
        const { candidateId } = req.params as { candidateId: string };
        const [onboarding, esi, epf, nomination] = await Promise.all([
            prisma.onboardingSubmission.findUnique({ where: { id: candidateId } }),
            prisma.eSISubmission.findFirst({ where: { candidateId } }),
            prisma.ePFSubmission.findFirst({ where: { candidateId } }),
            prisma.nominationSubmission.findFirst({ where: { candidateId } }),
        ]);
        return res.status(200).json({ success: true, data: { onboarding, esi, epf, nomination } });
    } catch (error) {
        return res.status(500).json({ success: false });
    }
};

// EXPORT VENDOR SUBMISSIONS
export const submitExportVendorRegistration = async (req: Request, res: Response) => {
    try {
        const {
            companyProfile,
            bankDetails,
            serviceCapabilities,
            experience,
            financial,
            personnel,
            compliance,
            sourceInquiryId,
        } = req.body || {};

        const email = typeof companyProfile?.email === "string" ? companyProfile.email.trim() : "";
        const vendorName =
            (typeof companyProfile?.legalName === "string" && companyProfile.legalName.trim()) ||
            (typeof companyProfile?.tradeName === "string" && companyProfile.tradeName.trim()) ||
            "";

        if (!email) return res.status(400).json({ success: false, message: "email is required" });
        if (!vendorName) return res.status(400).json({ success: false, message: "vendorName is required" });

        const registrationData = {
            companyProfile: companyProfile || {},
            bankDetails: bankDetails || {},
            serviceCapabilities: serviceCapabilities || {},
            experience: Array.isArray(experience) ? experience : [],
            financial: Array.isArray(financial) ? financial : [],
            personnel: Array.isArray(personnel) ? personnel : [],
            compliance: compliance || {},
            sourceInquiryId: typeof sourceInquiryId === "string" ? sourceInquiryId.trim() : null,
        };

        const existing = await prisma.exportVendorSubmission.findUnique({ where: { vendorEmail: email } }).catch(() => null);

        let submission;
        if (existing) {
            if (existing.reviewedAt && existing.remarks) {
                if (existing.revisionCount >= 2) {
                    return res.status(403).json({ success: false, message: "You've reached the 2-revision limit. Please contact us to continue." });
                }

                await prisma.exportVendorSubmissionRevision.create({
                    data: {
                        submissionId: existing.id,
                        vendorEmail: existing.vendorEmail,
                        revisionNumber: existing.revisionCount + 1,
                        companyProfile: existing.companyProfile as any,
                        bankDetails: existing.bankDetails as any,
                        serviceCapabilities: existing.serviceCapabilities as any,
                        experience: existing.experience as any,
                        financial: existing.financial as any,
                        personnel: existing.personnel as any,
                        compliance: existing.compliance as any,
                        highlightedSections: existing.highlightedSections as any,
                        remarks: existing.remarks,
                        reviewedBy: existing.reviewedBy,
                        reviewedAt: existing.reviewedAt,
                        submittedAt: existing.submittedAt,
                    }
                });
            }

            submission = await prisma.exportVendorSubmission.update({
                where: { vendorEmail: email },
                data: {
                    vendorName,
                    companyName: typeof companyProfile?.tradeName === "string" ? companyProfile.tradeName.trim() || null : null,
                    contactPerson: typeof companyProfile?.contactPerson === "string" ? companyProfile.contactPerson.trim() || null : null,
                    phone: typeof companyProfile?.mobile === "string" ? companyProfile.mobile.trim() || null : null,
                    companyProfile: registrationData.companyProfile,
                    bankDetails: registrationData.bankDetails,
                    serviceCapabilities: registrationData.serviceCapabilities,
                    experience: registrationData.experience,
                    financial: registrationData.financial,
                    personnel: registrationData.personnel,
                    compliance: registrationData.compliance,
                    sourceInquiryId: registrationData.sourceInquiryId,
                    reviewedAt: null,
                    reviewedBy: null,
                    remarks: null,
                    highlightedSections: [],
                    revisionCount: (existing.reviewedAt && existing.remarks) ? existing.revisionCount + 1 : existing.revisionCount,
                },
            });
        } else {
            submission = await prisma.exportVendorSubmission.create({
                data: {
                    vendorEmail: email,
                    vendorName,
                    companyName: typeof companyProfile?.tradeName === "string" ? companyProfile.tradeName.trim() || null : null,
                    contactPerson: typeof companyProfile?.contactPerson === "string" ? companyProfile.contactPerson.trim() || null : null,
                    phone: typeof companyProfile?.mobile === "string" ? companyProfile.mobile.trim() || null : null,
                    companyProfile: registrationData.companyProfile,
                    bankDetails: registrationData.bankDetails,
                    serviceCapabilities: registrationData.serviceCapabilities,
                    experience: registrationData.experience,
                    financial: registrationData.financial,
                    personnel: registrationData.personnel,
                    compliance: registrationData.compliance,
                    sourceInquiryId: registrationData.sourceInquiryId,
                },
            });
        }

        return res.status(existing ? 200 : 201).json({ success: true, data: submission });
    } catch (error) {
        console.error("Error submitting export vendor registration:", error);
        return res.status(500).json({ success: false, message: "We couldn't submit export vendor registration just now. Please try again." });
    }
};

export const getAllExportVendorSubmissions = async (req: Request, res: Response) => {
    try {
        const { search, limit, offset } = req.query as any;
        const take = Math.max(1, Math.min(100, parseInt(limit || "20", 10)));
        const skip = Math.max(0, parseInt(offset || "0", 10));
        const where: any = {};
        where.reviewedAt = null;
        if (search) {
            where.OR = [
                { vendorName: { contains: search, mode: 'insensitive' as any } },
                { vendorEmail: { contains: search, mode: 'insensitive' as any } },
            ];
        }
        const [total, submissions] = await Promise.all([
            prisma.exportVendorSubmission.count({ where }),
            prisma.exportVendorSubmission.findMany({ where, orderBy: { submittedAt: "desc" }, skip, take }),
        ]);
        return res.status(200).json({ success: true, data: submissions, total });
    } catch (error) {
        console.error("Error fetching export vendor submissions:", error);
        return res.status(500).json({ success: false, message: "We couldn't load export vendor submissions just now. Please try again in a moment." });
    }
};

export const getRejectedExportVendorSubmissions = async (req: Request, res: Response) => {
    try {
        const { limit, offset } = req.query as any;
        const take = Math.max(1, Math.min(100, parseInt(limit || "20", 10)));
        const skip = Math.max(0, parseInt(offset || "0", 10));

        const [total, submissions] = await Promise.all([
            prisma.exportVendorSubmission.count({
                where: {
                    reviewedAt: { not: null },
                    remarks: { not: null },
                },
            }),
            prisma.exportVendorSubmission.findMany({
                where: {
                    reviewedAt: { not: null },
                    remarks: { not: null },
                },
                orderBy: { reviewedAt: "desc" },
                skip,
                take,
            }),
        ]);

        return res.status(200).json({ success: true, data: submissions, total });
    } catch (error) {
        console.error("Error fetching rejected export vendor submissions:", error);
        return res.status(500).json({ success: false, message: "We couldn't load rejected export vendor submissions just now. Please try again in a moment." });
    }
};

export const getExportVendorSubmission = async (req: Request, res: Response) => {
    try {
        const { submissionId } = req.params as { submissionId: string };
        const submission = await prisma.exportVendorSubmission.findUnique({ where: { id: submissionId } });
        return submission ? res.status(200).json({ success: true, data: submission }) : res.status(404).json({ success: false, message: "Submission not found" });
    } catch (error) {
        console.error("Error fetching export vendor submission:", error);
        return res.status(500).json({ success: false, message: "We couldn't load submission just now. Please try again in a moment." });
    }
};

export const getExportVendorSubmissionByEmail = async (req: Request, res: Response) => {
    try {
        const { email } = req.params as { email: string };
        const submission = await prisma.exportVendorSubmission.findUnique({ where: { vendorEmail: email } });
        return submission ? res.status(200).json({ success: true, data: submission }) : res.status(404).json({ success: false, message: "Submission not found" });
    } catch (error) {
        console.error("Error fetching export vendor submission by email:", error);
        return res.status(500).json({ success: false, message: "We couldn't load submission by email just now. Please try again in a moment." });
    }
};

export const approveExportVendorSubmission = async (req: Request, res: Response) => {
    try {
        const { submissionId } = req.params as { submissionId: string };
        const { remarks } = req.body as { remarks?: string };
        const submission = await prisma.exportVendorSubmission.findUnique({ where: { id: submissionId } });
        if (!submission) return res.status(404).json({ success: false, message: "Submission not found" });

        // Create or update master exportVendor
        const p: any = prisma as any;
        const existingVendor = await p.exportVendor.findUnique({ where: { organizationId_email: { organizationId: DEFAULT_ORG_ID, email: submission.vendorEmail } } }).catch(() => null);
        const registrationData = buildRegistrationData(submission);
        const logisticsModes = extractLogisticsModes(submission.serviceCapabilities);
        let vendor;
        if (!existingVendor) {
            vendor = await p.exportVendor.create({
                data: {
                    vendorId: generateExportVendorId(),
                    vendorName: submission.vendorName,
                    companyName: submission.companyName || null,
                    contactPerson: submission.contactPerson || null,
                    email: submission.vendorEmail,
                    phone: submission.phone || null,
                    logisticsModes,
                    registrationData,
                    sourceInquiryId: submission.sourceInquiryId || null,
                    approvedAt: new Date(),
                    approvedBy: (req as any).user?.email || "system",
                    submissionId: submission.id,
                },
            });
        } else {
            vendor = await p.exportVendor.update({
                where: { organizationId_email: { organizationId: DEFAULT_ORG_ID, email: submission.vendorEmail } },
                data: {
                    vendorName: submission.vendorName,
                    companyName: submission.companyName || existingVendor.companyName,
                    contactPerson: submission.contactPerson || existingVendor.contactPerson,
                    phone: submission.phone || existingVendor.phone,
                    logisticsModes,
                    registrationData,
                    sourceInquiryId: submission.sourceInquiryId || existingVendor.sourceInquiryId,
                    approvedAt: new Date(),
                    approvedBy: (req as any).user?.email || "system",
                    submissionId: submission.id,
                },
            });
        }

        // update submission
        const updated = await prisma.exportVendorSubmission.update({
            where: { id: submissionId },
            data: {
                reviewedAt: new Date(),
                reviewedBy: (req as any).user?.email || "system",
                remarks: remarks || null,
            },
        });

        // send approval email
        const { sendExportVendorApprovalEmail } = require("../services/mailService");
        
        await AuditService.logAction({
            userId: (req as any).user?.id,
            ipAddress: req.ip,
            userAgent: req.headers["user-agent"],
            action: "Approved Export Vendor",
            moduleName: "ExportVendor",
            recordId: vendor.vendorId,
            previousValue: existingVendor,
            newValue: vendor,
        });

        try { await sendExportVendorApprovalEmail(submission.vendorEmail, submission.vendorName, vendor.vendorId); } catch (e) { console.error("Problem sending approval email.", e); }

        return res.status(200).json({ success: true, data: { submission: updated, vendor }, message: `Vendor approved. Vendor ID: ${vendor.vendorId}` });
    } catch (error) {
        console.error("Error approving export vendor submission:", error);
        return res.status(500).json({ success: false, message: "We couldn't approve submission just now. Please try again." });
    }
};

export const getAllExportVendors = async (req: Request, res: Response) => {
    try {
        const { search, mode, limit, offset } = req.query as any;
        const take = Math.max(1, Math.min(100, parseInt(limit || "100", 10)));
        const skip = Math.max(0, parseInt(offset || "0", 10));
        const where: any = {};

        if (search) {
            where.OR = [
                { vendorId: { contains: search, mode: "insensitive" as any } },
                { vendorName: { contains: search, mode: "insensitive" as any } },
                { companyName: { contains: search, mode: "insensitive" as any } },
                { email: { contains: search, mode: "insensitive" as any } },
            ];
        }
        if (mode && mode !== "All") {
            where.logisticsModes = { has: mode };
        }

        const [total, vendors] = await Promise.all([
            (prisma as any).exportVendor.count({ where }),
            (prisma as any).exportVendor.findMany({ where, orderBy: { approvedAt: "desc" }, skip, take }),
        ]);

        return res.status(200).json({ success: true, data: vendors, total });
    } catch (error) {
        console.error("Error fetching export vendor master records:", error);
        return res.status(500).json({ success: false, message: "We couldn't load export vendor master records just now. Please try again in a moment." });
    }
};

export const rejectExportVendorSubmission = async (req: Request, res: Response) => {
    try {
        const { submissionId } = req.params as { submissionId: string };
        const { remarks } = req.body as { remarks: string };
        if (!remarks) return res.status(400).json({ success: false, message: "remarks is required for rejection" });

        const submission = await prisma.exportVendorSubmission.findUnique({ where: { id: submissionId } });
        if (!submission) return res.status(404).json({ success: false, message: "Submission not found" });

        const updated = await prisma.exportVendorSubmission.update({
            where: { id: submissionId },
            data: {
                reviewedAt: new Date(),
                reviewedBy: (req as any).user?.email || "system",
                remarks,
            },
        });

        // Rejection email should not be sent for export vendors as per requirement
        // const { sendExportVendorRejectionEmail } = require("../services/mailService");
        // try { await sendExportVendorRejectionEmail(submission.vendorEmail, submission.vendorName, remarks); } catch (e) { console.error("Error sending rejection email", e); }

        return res.status(200).json({ success: true, data: updated, message: "Submission not approved and vendor notified." });
    } catch (error) {
        console.error("Error rejecting export vendor submission:", error);
        return res.status(500).json({ success: false, message: "We couldn't reject submission just now. Please try again." });
    }
};

export const requestRevisionExportVendorSubmission = async (req: Request, res: Response) => {
    try {
        const { submissionId } = req.params as { submissionId: string };
        const { remarks, highlightedSections } = req.body as { remarks: string, highlightedSections: string[] };
        if (!remarks) return res.status(400).json({ success: false, message: "remarks is required for revision request" });

        const submission = await prisma.exportVendorSubmission.findUnique({ where: { id: submissionId } });
        if (!submission) return res.status(404).json({ success: false, message: "Submission not found" });

        if (submission.revisionCount >= 2) {
            return res.status(403).json({ success: false, message: "Maximum revision limit (2) reached." });
        }

        const updated = await prisma.exportVendorSubmission.update({
            where: { id: submissionId },
            data: {
                reviewedAt: new Date(),
                reviewedBy: (req as any).user?.email || "system",
                remarks,
                highlightedSections: highlightedSections || [],
            },
        });

        // send revision email
        const { sendExportVendorRevisionEmail } = require("../services/mailService");
        try { await sendExportVendorRevisionEmail(submission.vendorEmail, submission.vendorName, remarks, highlightedSections || []); } catch (e) { console.error("Problem sending revision email.", e); }

        return res.status(200).json({ success: true, data: updated, message: "Revision requested and vendor notified" });
    } catch (error) {
        console.error("Error requesting revision for export vendor submission:", error);
        return res.status(500).json({ success: false, message: "We couldn't request revision." });
    }
};

export const getExportVendorSubmissionsRevisions = async (req: Request, res: Response) => {
    try {
        const submissionId = req.params.submissionId as string;
        const revisions = await prisma.exportVendorSubmissionRevision.findMany({
            where: { submissionId },
            orderBy: { revisionNumber: 'desc' }
        });
        return res.status(200).json({ success: true, data: revisions });
    } catch (error) {
        console.error("Error fetching export vendor submission revisions:", error);
        return res.status(500).json({ success: false, message: "We couldn't load revisions just now. Please try again in a moment." });
    }
};
