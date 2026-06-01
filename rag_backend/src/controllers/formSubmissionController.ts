import { Request, Response } from "express";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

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
            return res.status(400).json({ success: false, message: 'Employee number (candidateId) is required' });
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
        return res.status(500).json({ success: false, message: "Failed to submit onboarding form" });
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

// EXPORT INQUIRY FORMS
export const submitExportInquiryForm = async (req: Request, res: Response) => {
    try {
        const { vendorName, companyName, contactPerson, email, phone, department, formData } = req.body;
        const inquiryId = typeof req.body.inquiryId === "string" && req.body.inquiryId.trim()
            ? req.body.inquiryId.trim()
            : `exp_${Date.now()}`;

        if (!vendorName || typeof vendorName !== "string" || !vendorName.trim()) {
            return res.status(400).json({ success: false, message: "vendorName is required" });
        }

        if (!email || typeof email !== "string" || !email.trim()) {
            return res.status(400).json({ success: false, message: "email is required" });
        }

        const submission = await prisma.exportInquirySubmission.upsert({
            where: { inquiryId },
            update: {
                vendorName: vendorName.trim(),
                companyName: companyName || null,
                contactPerson: contactPerson || null,
                email: email.trim(),
                phone: phone || null,
                department: department || "Export",
                formData,
            },
            create: {
                inquiryId,
                vendorName: vendorName.trim(),
                companyName: companyName || null,
                contactPerson: contactPerson || null,
                email: email.trim(),
                phone: phone || null,
                department: department || "Export",
                formData,
            },
        });

        return res.status(201).json({ success: true, data: submission });
    } catch (error) {
        console.error("Error submitting export inquiry form:", error);
        return res.status(500).json({ success: false, message: "Failed to submit export inquiry form" });
    }
};

export const getExportInquirySubmission = async (req: Request, res: Response) => {
    try {
        const { inquiryId } = req.params as { inquiryId: string };
        const submission = await prisma.exportInquirySubmission.findUnique({ where: { inquiryId } });
        return submission ? res.status(200).json({ success: true, data: submission }) : res.status(404).json({ success: false });
    } catch (error) {
        return res.status(500).json({ success: false });
    }
};

export const getAllExportInquirySubmissions = async (req: Request, res: Response) => {
    try {
        const submissions = await prisma.exportInquirySubmission.findMany({ orderBy: { submittedAt: "desc" } });
        return res.status(200).json({ success: true, data: submissions });
    } catch (error) {
        return res.status(500).json({ success: false });
    }
};

export const updateExportInquirySubmissionStatus = async (req: Request, res: Response) => {
    try {
        const { submissionId } = req.params as { submissionId: string };
        const { status, remarks } = req.body as { status?: string; remarks?: string };

        // Fetch existing submission
        const submission = await prisma.exportInquirySubmission.findUnique({ where: { id: submissionId } });
        if (!submission) return res.status(404).json({ success: false, message: "Export inquiry submission not found" });

        // If marking reviewed, create an ExportVendor master record (if not already exists)
        let createdVendor = null;
        if (status === "Reviewed") {
            // Check if a master vendor already exists for this email
            const p: any = prisma as any;
            const existing = await p.exportVendor.findUnique({ where: { email: submission.email } }).catch(() => null);
            if (!existing) {
                createdVendor = await p.exportVendor.create({
                    data: {
                        vendorId: generateExportVendorId(),
                        vendorName: submission.vendorName,
                        companyName: submission.companyName || null,
                        contactPerson: submission.contactPerson || null,
                        email: submission.email,
                        phone: submission.phone || null,
                        approvedAt: new Date(),
                        remarks: remarks || null,
                        sourceInquiryId: submission.inquiryId,
                    },
                });
            } else {
                // Optionally update remarks/approvedAt
                createdVendor = await p.exportVendor.update({ where: { email: submission.email }, data: { remarks: remarks || existing.remarks } });
            }
        }

        const updated = await prisma.exportInquirySubmission.update({ where: { id: submissionId }, data: { updatedAt: new Date() } });

        return res.status(200).json({ success: true, data: { submission: updated, vendor: createdVendor } });
    } catch (error) {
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
        return res.status(500).json({ success: false, message: "Failed to submit export vendor registration" });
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
        return res.status(500).json({ success: false, message: "Failed to fetch export vendor submissions" });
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
        return res.status(500).json({ success: false, message: "Failed to fetch rejected export vendor submissions" });
    }
};

export const getExportVendorSubmission = async (req: Request, res: Response) => {
    try {
        const { submissionId } = req.params as { submissionId: string };
        const submission = await prisma.exportVendorSubmission.findUnique({ where: { id: submissionId } });
        return submission ? res.status(200).json({ success: true, data: submission }) : res.status(404).json({ success: false, message: "Submission not found" });
    } catch (error) {
        console.error("Error fetching submission:", error);
        return res.status(500).json({ success: false, message: "Server error" });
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
        const existingVendor = await p.exportVendor.findUnique({ where: { email: submission.vendorEmail } }).catch(() => null);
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
                    submissionId: submission.id,
                },
            });
        } else {
            vendor = await p.exportVendor.update({
                where: { email: submission.vendorEmail },
                data: {
                    vendorName: submission.vendorName,
                    companyName: submission.companyName || existingVendor.companyName,
                    contactPerson: submission.contactPerson || existingVendor.contactPerson,
                    phone: submission.phone || existingVendor.phone,
                    logisticsModes,
                    registrationData,
                    sourceInquiryId: submission.sourceInquiryId || existingVendor.sourceInquiryId,
                    approvedAt: new Date(),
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
        try { await sendExportVendorApprovalEmail(submission.vendorEmail, submission.vendorName, vendor.vendorId); } catch (e) { console.error("Error sending approval email", e); }

        return res.status(200).json({ success: true, data: { submission: updated, vendor }, message: `Vendor approved. Vendor ID: ${vendor.vendorId}` });
    } catch (error) {
        console.error("Error approving export vendor submission:", error);
        return res.status(500).json({ success: false, message: "Failed to approve submission" });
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
        return res.status(500).json({ success: false, message: "Failed to fetch export vendor master records" });
    }
};

export const createExportInquiryPackage = async (req: Request, res: Response) => {
    try {
        const { packageId, selectedForms, vendors } = req.body as {
            packageId?: string;
            selectedForms?: string[];
            vendors?: Array<{ vendorId?: string; vendorName: string; vendorEmail: string; link: string }>;
        };

        const resolvedPackageId = packageId?.trim() || `pkg_${Date.now()}`;
        const forms = Array.isArray(selectedForms) ? selectedForms.filter(Boolean) : [];
        const recipients = Array.isArray(vendors) ? vendors.filter((vendor) => vendor.vendorEmail && vendor.vendorName && vendor.link) : [];

        if (!forms.length) return res.status(400).json({ success: false, message: "selectedForms is required" });
        if (!recipients.length) return res.status(400).json({ success: false, message: "vendors is required" });

        const p: any = prisma as any;
        const result = await p.$transaction(async (tx: any) => {
            const pkg = await tx.exportInquiryPackage.upsert({
                where: { packageId: resolvedPackageId },
                update: {
                    selectedForms: forms,
                    createdBy: (req as any).user?.email || "system",
                },
                create: {
                    packageId: resolvedPackageId,
                    selectedForms: forms,
                    createdBy: (req as any).user?.email || "system",
                },
            });

            await tx.exportInquiryPackageRecipient.deleteMany({ where: { packageId: resolvedPackageId } });
            await tx.exportInquiryPackageRecipient.createMany({
                data: recipients.map((vendor) => ({
                    packageId: resolvedPackageId,
                    vendorId: vendor.vendorId || null,
                    vendorName: vendor.vendorName,
                    vendorEmail: vendor.vendorEmail,
                    link: vendor.link,
                })),
            });

            return tx.exportInquiryPackage.findUnique({
                where: { packageId: resolvedPackageId },
                include: { recipients: true },
            }) || pkg;
        });

        return res.status(201).json({ success: true, data: result });
    } catch (error) {
        console.error("Error creating export inquiry package:", error);
        return res.status(500).json({ success: false, message: "Failed to create inquiry package" });
    }
};

export const getAllExportInquiryPackages = async (_req: Request, res: Response) => {
    try {
        const packages = await (prisma as any).exportInquiryPackage.findMany({
            orderBy: { createdAt: "desc" },
            include: { recipients: true },
        });
        return res.status(200).json({ success: true, data: packages });
    } catch (error) {
        console.error("Error fetching export inquiry packages:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch inquiry packages" });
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

        // send rejection email
        const { sendExportVendorRejectionEmail } = require("../services/mailService");
        try { await sendExportVendorRejectionEmail(submission.vendorEmail, submission.vendorName, remarks); } catch (e) { console.error("Error sending rejection email", e); }

        return res.status(200).json({ success: true, data: updated, message: "Submission rejected and vendor notified" });
    } catch (error) {
        console.error("Error rejecting export vendor submission:", error);
        return res.status(500).json({ success: false, message: "Failed to reject submission" });
    }
};
