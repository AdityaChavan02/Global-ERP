import { protect } from "../prisma/fieldCrypto";
import { Request, Response } from "express";
import { PrismaClient, InquiryFormType } from "@prisma/client";
import { randomUUID } from "crypto";
import { AuthRequest } from "../middleware/authMiddleware";
import { AuditService } from "../services/audit.service";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";
import {
  sendInquiryFormEmail,
  sendInquirySubmissionNotification,
  sendInquiryApprovalEmail,
  sendInquiryRejectionEmail,
} from "../services/mailService";

const prisma = protect(new PrismaClient());

// ─── Helpers ──────────────────────────────────────────────────────────────────

const generateInquiryReference = async (): Promise<string> => {
  const currentYear = new Date().getFullYear();
  let sequence = await prisma.inquiryReferenceSequence.findUnique({
    where: { organizationId_year: { organizationId: DEFAULT_ORG_ID, year: currentYear } },
  });
  if (!sequence) {
    sequence = await prisma.inquiryReferenceSequence.create({ data: { year: currentYear, sequence: 1 } });
  } else {
    sequence = await prisma.inquiryReferenceSequence.update({
      where: { organizationId_year: { organizationId: DEFAULT_ORG_ID, year: currentYear } },
      data: { sequence: sequence.sequence + 1 },
    });
  }
  return `${currentYear}/EXIM/${String(sequence.sequence).padStart(5, "0")}`;
};

const generateAccessToken = (): string => randomUUID();

const APP_BASE_URL = process.env.APP_BASE_URL || "http://localhost:5173";

const supportedVendorFormTypes = new Set(["OCEAN_FREIGHT", "AIR_FREIGHT", "PACKING_LABELLING_WH_RFQ"]);

const buildInquiryFormLink = (accessToken: string, formType: string) =>
  `${APP_BASE_URL}/export/inquiry-form?token=${accessToken}&formType=${encodeURIComponent(formType)}`;

const buildShipmentDetails = (formType: string, sectionA: any, sectionB: any, sectionC: any) => {
  if (formType === "PACKING_LABELLING_WH_RFQ") {
    return sectionA?.shipmentReference ? `Shipment Reference: ${sectionA.shipmentReference}` : undefined;
  }
  if (formType === "AIR_FREIGHT") {
    return sectionC?.airportOfOrigin ? `Origin: ${sectionC.airportOfOrigin} -> Destination: ${sectionC.airportOfDestination || ""}` : undefined;
  }
  if (formType === "TRANSPORT" || formType === "ROAD_FREIGHT") {
    return sectionB?.placeOfReceipt ? `Pickup: ${sectionB.placeOfReceipt} -> Delivery: ${sectionB.placeOfDelivery || ""}` : undefined;
  }
  if (formType === "CUSTOMS_CLEARANCE") {
    return sectionA?.serviceType ? `Service Type: ${sectionA.serviceType}` : undefined;
  }
  return sectionA?.shipmentDirection ? `Shipment Direction: ${sectionA.shipmentDirection}` : undefined;
};

const recordInquiryAudit = async (
  inquiryId: string,
  action: string,
  actor: string,
  submissionId?: string | null,
  remarks?: string | null,
  metadata?: any
) => {
  await (prisma as any).inquiryAuditLog.create({
    data: {
      inquiryId,
      submissionId: submissionId || null,
      action,
      actor,
      remarks: remarks || null,
      metadata: metadata || undefined,
    },
  });
};

// ─── EXIM: Create new inquiry & send vendor emails ────────────────────────────

export const createInquiry = async (req: AuthRequest, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
  try {
    const { formType, sectionA, sectionB, sectionC, sectionD, vendorIds, vendorEmails, expiresAt } = req.body;
    const userEmail = (req.user?.email as string | undefined) || "system";

    const normalizedFormType = String(formType || "").trim().toUpperCase();
    const isRfq = normalizedFormType === "PACKING_LABELLING_WH_RFQ";

    if (!normalizedFormType || !sectionA || !sectionB || !sectionC) {
      return res.status(400).json({ success: false, message: "Please add form type and sections A, B, C." });
    }
    if (!supportedVendorFormTypes.has(normalizedFormType)) {
      return res.status(400).json({ success: false, message: "This inquiry type does not have an active vendor form yet" });
    }
    if (isRfq && !sectionD) {
      return res.status(400).json({ success: false, message: "Section D (Storage Requirements) is needed for Packing/Labelling/Warehouse RFQ." });
    } if (!vendorIds || !Array.isArray(vendorIds) || vendorIds.length === 0) {
      return res.status(400).json({ success: false, message: "At least one vendor needs to be selected." });
    }

    const referenceNumber = await generateInquiryReference();

    // Auto-populate inquiryRefNo in sectionA with the generated reference number
    const sectionAWithRef = { ...sectionA, inquiryRefNo: referenceNumber };

    const inquiry = await db.exportInquiry.create({
      data: {
        referenceNumber,
        formType: normalizedFormType as InquiryFormType,
        sectionA: sectionAWithRef,
        sectionB,
        sectionC,
        sectionD: isRfq ? sectionD : undefined,
        createdBy: userEmail,
        status: "SENT",
        sentAt: new Date(),
        expiresAt: expiresAt ? new Date(expiresAt) : null,
        vendorAssignments: {
          create: (vendorIds as string[]).map((vendorId: string, index: number) => ({
            vendorId,
            vendorEmail: (vendorEmails as string[])?.[index] || "",
            accessToken: generateAccessToken(),
          })),
        },
      },
      include: { vendorAssignments: true },
    });

    await recordInquiryAudit(inquiry.id, "CREATED", userEmail, null, null, {
      formType: inquiry.formType,
      vendorCount: inquiry.vendorAssignments.length,
    });
    
    await AuditService.logAction({
      userId: req.user?.id,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
      action: "Created Export Inquiry",
      moduleName: "ExportInquiry",
      recordId: inquiry.id,
      newValue: inquiry,
    });

    // Send email to each vendor with their unique form link
    const emailResults = await Promise.allSettled(
      inquiry.vendorAssignments.map((assignment) => {
        const formLink = buildInquiryFormLink(assignment.accessToken, inquiry.formType);
        const shipmentDetails = buildShipmentDetails(inquiry.formType, sectionA, sectionB, sectionC);
        return sendInquiryFormEmail(
          assignment.vendorEmail,
          assignment.vendorEmail,
          referenceNumber,
          formLink,
          shipmentDetails,
          inquiry.formType
        );
      })
    );

    const emailsFailed = emailResults.filter((r) => r.status === "rejected").length;

    return res.status(201).json({
      success: true,
      data: inquiry,
      message: emailsFailed > 0
        ? `Inquiry created. ${inquiry.vendorAssignments.length - emailsFailed} of ${inquiry.vendorAssignments.length} emails sent.`
        : `Inquiry created and sent to ${inquiry.vendorAssignments.length} vendor(s).`,
    });
  } catch (error) {
    console.error("Error creating inquiry:", error);
    return res.status(500).json({ success: false, message: "We couldn't create inquiry just now. Please try again." });
  }
};

// ─── VENDOR: Get inquiry by access token ─────────────────────────────────────

export const getInquiryByToken = async (req: Request, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
  try {
    const token = String(req.params.token);

    const assignment = await db.inquiryVendorAssignment.findUnique({
      where: { accessToken: token },
      include: { inquiry: true, submission: true },
    });

    if (!assignment) {
      return res.status(404).json({ success: false, message: "Invalid or expired access token" });
    }

    const { inquiry, submission } = assignment;
    let formMode = submission && submission.status !== "REJECTED" ? "VIEW" : "EDIT";
    if (inquiry.expiresAt && new Date() > new Date(inquiry.expiresAt)) {
      formMode = "EXPIRED";
    }

    return res.status(200).json({
      success: true,
      data: {
        inquiry: {
          id: inquiry.id,
          referenceNumber: inquiry.referenceNumber,
          formType: inquiry.formType,
          sectionA: inquiry.sectionA,
          sectionB: inquiry.sectionB,
          sectionC: inquiry.sectionC,
          sectionD: inquiry.sectionD,   // Storage Requirements for PACKING_LABELLING_WH_RFQ
          expiresAt: inquiry.expiresAt,
        },
        submission: submission
          ? {
            id: submission.id,
            status: submission.status,
            sectionD: submission.sectionD,
            sectionE: submission.sectionE,
            sectionF: submission.sectionF,
            sectionF1: (submission as any).sectionF1,
            sectionF2: (submission as any).sectionF2,
            sectionG: submission.sectionG,
            sectionH: submission.sectionH,
            remarks: submission.remarks,
          }
          : null,
        formMode,
        vendorEmail: assignment.vendorEmail,
      },
    });
  } catch (error) {
    console.error("Error fetching inquiry:", error);
    return res.status(500).json({ success: false, message: "We couldn't load inquiry just now. Please try again in a moment." });
  }
};

// ─── VENDOR: Submit inquiry response ─────────────────────────────────────────

export const submitInquiryResponse = async (req: Request, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
  try {
    const token = String(req.params.token);
    const { sectionD, sectionE, sectionF, sectionF1, sectionF2, sectionG, sectionH } = req.body;

    const assignment = await db.inquiryVendorAssignment.findUnique({
      where: { accessToken: token },
      include: { submission: true, inquiry: true },
    });

    if (!assignment) {
      return res.status(404).json({ success: false, message: "Invalid or expired access token" });
    }
    if (assignment.inquiry.expiresAt && new Date() > new Date(assignment.inquiry.expiresAt)) {
      return res.status(400).json({ success: false, message: "This inquiry has ended and can no longer be submitted." });
    }
    if (assignment.submission?.status === "SUBMITTED" || assignment.submission?.status === "APPROVED") {
      return res.status(400).json({ success: false, message: "Form has already been submitted. You can't yet resubmit." });
    }

    const submission = await (db.inquirySubmission as any).upsert({
      where: { assignmentId: assignment.id },
      update: {
        sectionD, sectionE, sectionF, sectionF1, sectionF2, sectionG, sectionH,
        status: "SUBMITTED",
        submittedAt: new Date(),
      },
      create: {
        inquiryId: assignment.inquiryId,
        assignmentId: assignment.id,
        vendorId: assignment.vendorId,
        vendorEmail: assignment.vendorEmail,
        sectionD, sectionE, sectionF, sectionF1, sectionF2, sectionG, sectionH,
        status: "SUBMITTED",
        submittedAt: new Date(),
      },
    });

    await db.exportInquiry.update({ where: { id: assignment.inquiryId }, data: { status: "SUBMITTED" } });
    await recordInquiryAudit(assignment.inquiryId, assignment.submission?.status === "REJECTED" ? "RESUBMITTED" : "SUBMITTED", assignment.vendorEmail, submission.id);

    // Notify EXIM team that a vendor submitted
    try {
      const inquiry = await db.exportInquiry.findUnique({ where: { id: assignment.inquiryId } });
      const eximEmail = inquiry?.createdBy && inquiry.createdBy !== "system"
        ? inquiry.createdBy
        : process.env.MAIL_USER || "";
      if (eximEmail) {
        const reviewLink = `${APP_BASE_URL}/export-dashboard`;
        await sendInquirySubmissionNotification(
          eximEmail,
          assignment.vendorEmail,
          inquiry?.referenceNumber || assignment.inquiryId,
          reviewLink,
          inquiry?.formType
        );
      }
    } catch (mailError) {
      console.error("Failed to send submission notification:", mailError);
    }

    return res.status(200).json({ success: true, data: submission, message: "Response submitted successfully" });
  } catch (error) {
    console.error("Error submitting response:", error);
    return res.status(500).json({ success: false, message: "We couldn't submit response just now. Please try again." });
  }
};

// ─── VENDOR: Get own submissions ──────────────────────────────────────────────

export const getVendorSubmissions = async (req: AuthRequest, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
  try {
    const vendorEmail = (req.user?.email as string | undefined) || "";
    if (!vendorEmail) {
      return res.status(400).json({ success: false, message: "Please add vendor email." });
    }
    const submissions = await db.inquirySubmission.findMany({
      where: { vendorEmail },
      include: { inquiry: true },
      orderBy: { createdAt: "desc" },
    });
    return res.status(200).json({ success: true, data: submissions });
  } catch (error) {
    console.error("Error fetching vendor submissions:", error);
    return res.status(500).json({ success: false, message: "We couldn't load submissions just now. Please try again in a moment." });
  }
};

// ─── EXIM: Get all submissions for one inquiry ────────────────────────────────

export const getInquirySubmissions = async (req: Request, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
  try {
    const inquiryId = String(req.params.inquiryId);
    const status = typeof req.query.status === "string" ? req.query.status.trim().toUpperCase() : "";
    const submissions = await db.inquirySubmission.findMany({
      where: {
        inquiryId,
        ...(status ? { status: status as any } : {}),
      },
      include: { inquiry: true },
      orderBy: { submittedAt: "desc" },
    });
    return res.status(200).json({ success: true, data: submissions });
  } catch (error) {
    console.error("Error fetching inquiry submissions:", error);
    return res.status(500).json({ success: false, message: "We couldn't load submissions just now. Please try again in a moment." });
  }
};

export const listRejectedInquirySubmissions = async (req: Request, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
  try {
    const take = Math.max(1, Math.min(100, parseInt((req.query.limit as string) || "50", 10)));
    const skip = Math.max(0, parseInt((req.query.offset as string) || "0", 10));
    const formType = typeof req.query.formType === "string" && req.query.formType ? req.query.formType : undefined;
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";

    const where: any = {
      status: "REJECTED",
      ...(formType ? { inquiry: { formType: formType as InquiryFormType } } : {}),
      ...(search ? {
        OR: [
          { vendorEmail: { contains: search, mode: "insensitive" } },
          { inquiry: { referenceNumber: { contains: search, mode: "insensitive" } } },
        ],
      } : {}),
    };

    const [submissions, total] = await Promise.all([
      db.inquirySubmission.findMany({
        where,
        include: { inquiry: true },
        orderBy: { rejectedAt: "desc" },
        take,
        skip,
      }),
      db.inquirySubmission.count({ where }),
    ]);

    return res.status(200).json({ success: true, data: submissions, pagination: { total, limit: take, offset: skip } });
  } catch (error) {
    console.error("Error fetching rejected inquiry submissions:", error);
    return res.status(500).json({ success: false, message: "We couldn't load rejected submissions just now. Please try again in a moment." });
  }
};

// ─── EXIM: Send inquiry to vendors (resend) ───────────────────────────────────

export const sendInquiry = async (req: Request, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
  try {
    const { inquiryId } = req.body as { inquiryId: string };
    const inquiry = await db.exportInquiry.findFirst({
      where: { id: inquiryId, deletedAt: null },
      include: { vendorAssignments: true },
    });
    if (!inquiry) {
      return res.status(404).json({ success: false, message: "We couldn't find inquiry. It may have been moved or removed." });
    }

    // Resend emails
    await Promise.allSettled(
      inquiry.vendorAssignments.map((assignment) => {
        const formLink = buildInquiryFormLink(assignment.accessToken, inquiry.formType);
        const shipmentDetails = buildShipmentDetails(inquiry.formType, inquiry.sectionA, inquiry.sectionB, inquiry.sectionC);
        return sendInquiryFormEmail(
          assignment.vendorEmail,
          assignment.vendorEmail,
          inquiry.referenceNumber,
          formLink,
          shipmentDetails,
          inquiry.formType
        );
      })
    );

    const updatedInquiry = await db.exportInquiry.update({
      where: { id: inquiryId },
      data: { status: "SENT", sentAt: new Date() },
    });
    await recordInquiryAudit(inquiryId, "RESENT", "system", null, null, { formType: inquiry.formType });
    return res.status(200).json({ success: true, data: updatedInquiry, message: "Inquiry sent to vendors" });
  } catch (error) {
    console.error("Error sending inquiry:", error);
    return res.status(500).json({ success: false, message: "We couldn't send inquiry just now. Please try again." });
  }
};

// ─── EXIM: Approve submission ─────────────────────────────────────────────────

export const approveSubmission = async (req: AuthRequest, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
  try {
    const submissionId = String(req.params.submissionId);
    const userEmail = (req.user?.email as string | undefined) || "system";
    
    const submission = await db.inquirySubmission.findUnique({
      where: { id: submissionId },
      include: { inquiry: true },
    });
    if (!submission) return res.status(404).json({ success: false, message: "Submission not found" });

    const updated = await db.inquirySubmission.update({
      where: { id: submissionId },
      data: { status: "APPROVED", approvedAt: new Date(), reviewedBy: userEmail },
    });

    const revisionHistory = await (prisma as any).inquiryAuditLog.findMany({
      where: {
        inquiryId: submission.inquiryId,
        submissionId: submission.id,
        action: { in: ["REVISION_REQUESTED", "RESUBMITTED"] },
      },
      orderBy: { createdAt: "asc" },
    });

    await (prisma as any).approvedInquiryArchive.upsert({
      where: { submissionId: submission.id },
      update: {
        inquirySnapshot: submission.inquiry,
        submissionSnapshot: updated,
        approvalStatus: "APPROVED",
        revisionHistory,
        approvedAt: new Date(),
        approvedBy: userEmail,
      },
      create: {
        inquiryId: submission.inquiryId,
        submissionId: submission.id,
        referenceNumber: submission.inquiry.referenceNumber,
        formType: submission.inquiry.formType,
        vendorId: submission.vendorId,
        vendorEmail: submission.vendorEmail,
        inquirySnapshot: submission.inquiry,
        submissionSnapshot: updated,
        approvalStatus: "APPROVED",
        revisionHistory,
        approvedAt: new Date(),
        approvedBy: userEmail,
      },
    });

    await AuditService.logAction({
      userId: req.user?.id,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
      action: "Approved Export Inquiry Submission",
      moduleName: "ExportInquiry",
      recordId: submission.inquiryId,
      previousValue: submission,
      newValue: updated,
    });

    await recordInquiryAudit(submission.inquiryId, "APPROVED", userEmail, submission.id, null, { archiveCreated: true });

    // Email vendor
    try {
      await sendInquiryApprovalEmail(
        submission.vendorEmail,
        submission.vendorEmail,
        submission.inquiry?.referenceNumber || submission.inquiryId,
        submission.inquiry?.formType
      );
    } catch (mailError) {
      console.error("Failed to send approval email:", mailError);
    }

    return res.status(200).json({ success: true, data: submission, message: "Submission approved" });
  } catch (error) {
    console.error("Error approving submission:", error);
    return res.status(500).json({ success: false, message: "Failed to approve submission" });
  }
};

// ─── EXIM: Reject submission ──────────────────────────────────────────────────

export const rejectSubmission = async (req: AuthRequest, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
  try {
    const submissionId = String(req.params.submissionId);
    const { remarks } = req.body as { remarks: string };
    const userEmail = (req.user?.email as string | undefined) || "system";
    const submission = await db.inquirySubmission.update({
      where: { id: submissionId },
      data: { status: "REJECTED", rejectedAt: new Date(), reviewedBy: userEmail, remarks },
      include: { inquiry: true },
    });
    await recordInquiryAudit(submission.inquiryId, "REVISION_REQUESTED", userEmail, submission.id, remarks);

    // Email vendor with resubmit link
    try {
      const assignment = await db.inquiryVendorAssignment.findUnique({ where: { id: submission.assignmentId } });
      const resubmitLink = assignment
        ? buildInquiryFormLink(assignment.accessToken, submission.inquiry.formType)
        : `${APP_BASE_URL}/export/inquiry-form`;
      await sendInquiryRejectionEmail(
        submission.vendorEmail,
        submission.vendorEmail,
        submission.inquiry?.referenceNumber || submission.inquiryId,
        remarks,
        resubmitLink,
        submission.inquiry?.formType
      );
    } catch (mailError) {
      console.error("Failed to send rejection email:", mailError);
    }

    return res.status(200).json({ success: true, data: submission, message: "Submission not approved. Vendor can now resubmit with corrections." });
  } catch (error) {
    console.error("Error rejecting submission:", error);
    return res.status(500).json({ success: false, message: "Failed to reject submission" });
  }
};

// ─── EXIM: List all inquiries ─────────────────────────────────────────────────

export const listInquiries = async (req: Request, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
  try {
    const take = Math.max(1, Math.min(100, parseInt((req.query.limit as string) || "20", 10)));
    const skip = Math.max(0, parseInt((req.query.offset as string) || "0", 10));
    const formTypeRaw = typeof req.query.formType === "string" ? req.query.formType : undefined;
    const statusRaw = typeof req.query.status === "string" ? req.query.status : undefined;
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const vendorEmail = typeof req.query.vendorEmail === "string" ? req.query.vendorEmail.trim() : "";
    const dateFrom = typeof req.query.dateFrom === "string" && req.query.dateFrom ? new Date(req.query.dateFrom) : null;
    const dateTo = typeof req.query.dateTo === "string" && req.query.dateTo ? new Date(req.query.dateTo) : null;
    const includeDeleted = req.query.includeDeleted === "true";
    const createdAt: any = {};
    if (dateFrom && !Number.isNaN(dateFrom.getTime())) createdAt.gte = dateFrom;
    if (dateTo && !Number.isNaN(dateTo.getTime())) {
      const endOfDay = new Date(dateTo);
      endOfDay.setHours(23, 59, 59, 999);
      createdAt.lte = endOfDay;
    }

    const where: any = {
      ...(formTypeRaw ? { formType: formTypeRaw as InquiryFormType } : {}),
      ...(statusRaw ? { status: statusRaw.toUpperCase() as any } : {}),
      ...(Object.keys(createdAt).length ? { createdAt } : {}),
      ...(vendorEmail ? { vendorAssignments: { some: { vendorEmail: { contains: vendorEmail, mode: "insensitive" } } } } : {}),
      ...(search ? {
        OR: [
          { referenceNumber: { contains: search, mode: "insensitive" } },
          { createdBy: { contains: search, mode: "insensitive" } },
          { vendorAssignments: { some: { vendorEmail: { contains: search, mode: "insensitive" } } } },
        ],
      } : {}),
      ...(includeDeleted ? {} : { deletedAt: null }),
    };

    const [inquiries, total] = await Promise.all([
      db.exportInquiry.findMany({
        where,
        include: { vendorAssignments: { include: { submission: true } } },
        orderBy: { createdAt: "desc" },
        take,
        skip,
      }),
      db.exportInquiry.count({ where }),
    ]);

    return res.status(200).json({ success: true, data: inquiries, pagination: { total, limit: take, offset: skip } });
  } catch (error) {
    console.error("Error fetching inquiries:", error);
    return res.status(500).json({ success: false, message: "We couldn't load inquiries just now. Please try again in a moment." });
  }
};

export const listApprovedInquiryArchives = async (req: Request, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
  try {
    const take = Math.max(1, Math.min(100, parseInt((req.query.limit as string) || "50", 10)));
    const skip = Math.max(0, parseInt((req.query.offset as string) || "0", 10));
    const formType = typeof req.query.formType === "string" && req.query.formType ? req.query.formType : undefined;
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const where: any = {
      ...(formType ? { formType: formType as InquiryFormType } : {}),
      ...(search ? {
        OR: [
          { referenceNumber: { contains: search, mode: "insensitive" } },
          { vendorEmail: { contains: search, mode: "insensitive" } },
        ],
      } : {}),
    };

    const [archives, total] = await Promise.all([
      (prisma as any).approvedInquiryArchive.findMany({
        where,
        orderBy: { approvedAt: "desc" },
        take,
        skip,
      }),
      (prisma as any).approvedInquiryArchive.count({ where }),
    ]);

    return res.status(200).json({ success: true, data: archives, pagination: { total, limit: take, offset: skip } });
  } catch (error) {
    console.error("Error fetching approved inquiry archives:", error);
    return res.status(500).json({ success: false, message: "We couldn't load approved inquiry archives just now. Please try again in a moment." });
  }
};

export const compareApprovedInquiry = async (req: Request, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
  try {
    const archiveId = String(req.params.archiveId);
    const inquiryId = typeof req.query.inquiryId === "string" ? req.query.inquiryId : undefined;

    const archive = await (prisma as any).approvedInquiryArchive.findUnique({ where: { id: archiveId } });
    if (!archive) return res.status(404).json({ success: false, message: "We couldn't find approved inquiry archive. It may have been moved or removed." });

    const inquiry = inquiryId
      ? await db.exportInquiry.findUnique({
        where: { id: inquiryId },
        include: { vendorAssignments: { include: { submission: true } }, submissions: true },
      })
      : null;

    return res.status(200).json({ success: true, data: { archive, inquiry } });
  } catch (error) {
    console.error("Error comparing approved inquiry:", error);
    return res.status(500).json({ success: false, message: "We couldn't compare approved inquiry." });
  }
};

export const deleteInquiry = async (req: AuthRequest, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
  try {
    const inquiryId = String(req.params.inquiryId);
    const { reason } = req.body as { reason?: string };
    const userEmail = (req.user?.email as string | undefined) || "system";
    if (!reason?.trim()) {
      return res.status(400).json({ success: false, message: "Please add reason for deletion." });
    }

    const inquiry = await db.exportInquiry.findUnique({ where: { id: inquiryId } });
    if (!inquiry || (inquiry as any).deletedAt) {
      return res.status(404).json({ success: false, message: "We couldn't find inquiry. It may have been moved or removed." });
    }

    const deleted = await db.exportInquiry.update({
      where: { id: inquiryId },
      data: { deletedAt: new Date(), deletedBy: userEmail, deletionReason: reason.trim() },
    });
    await recordInquiryAudit(inquiryId, "DELETED", userEmail, null, reason.trim(), { previousStatus: inquiry.status });
    
    await AuditService.logAction({
      userId: req.user?.id,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
      action: "Deleted Export Inquiry",
      moduleName: "ExportInquiry",
      recordId: inquiryId,
      previousValue: inquiry,
      newValue: deleted,
    });

    return res.status(200).json({ success: true, data: deleted, message: "Inquiry removed." });
  } catch (error) {
    console.error("Error deleting inquiry:", error);
    return res.status(500).json({ success: false, message: "We couldn't remove inquiry just now. Please try again." });
  }
};
