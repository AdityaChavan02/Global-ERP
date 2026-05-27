import { Request, Response } from "express";
import { PrismaClient, Prisma } from "@prisma/client";

const prisma = new PrismaClient();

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
        const { inquiryId, vendorName, companyName, contactPerson, email, phone, department, formData } = req.body;

        if (!inquiryId || typeof inquiryId !== "string" || !inquiryId.trim()) {
            return res.status(400).json({ success: false, message: "inquiryId is required" });
        }

        const submission = await prisma.exportInquirySubmission.upsert({
            where: { inquiryId },
            update: {
                vendorName,
                companyName: companyName || null,
                contactPerson: contactPerson || null,
                email,
                phone: phone || null,
                department: department || "Export",
                formData,
                status: "Pending",
            },
            create: {
                inquiryId,
                vendorName,
                companyName: companyName || null,
                contactPerson: contactPerson || null,
                email,
                phone: phone || null,
                department: department || "Export",
                formData,
                status: "Pending",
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
        const { status } = req.body;
        const updated = await prisma.exportInquirySubmission.update({ where: { id: submissionId }, data: { status } });
        return res.status(200).json({ success: true, data: updated });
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
