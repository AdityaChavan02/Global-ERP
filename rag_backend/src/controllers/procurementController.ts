// src/controllers/procurementController.ts
import { Request, Response } from "express";
import prisma from "../prisma/client";
import { AuthRequest } from "../middleware/authMiddleware";
import { sendVendorRegistrationRevisionEmail } from "../services/mailService";
import {
  getVendorEscalationContacts,
  syncVendorEscalationContacts,
  withEscalationMatrix,
} from "../services/vendorEscalationContacts";

const isUUID = (id: string) => /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(id);

/**
 * Generate the next sequential vendor ID in format V-1, V-2, V-3, etc.
 * Uses a dedicated sequence table to ensure uniqueness even under concurrent requests.
 */
async function generateNextVendorId(): Promise<string> {
  // Use upsert to ensure the sequence record exists
  const SEQUENCE_ID = "vendor-seq";
  
  const sequence = await prisma.$transaction(async (tx) => {
    // Get or create the sequence record
    let seq = await (tx as any).vendorSequence.findFirst({
      where: { id: SEQUENCE_ID }
    });
    
    if (!seq) {
      seq = await (tx as any).vendorSequence.create({
        data: { id: SEQUENCE_ID, lastNum: 0 }
      });
    }
    
    // Increment the counter
    const updated = await (tx as any).vendorSequence.update({
      where: { id: SEQUENCE_ID },
      data: { lastNum: { increment: 1 } }
    });
    
    return updated;
  });
  
  return `V-${sequence.lastNum}`;
}

function deepMerge(target: any, source: any): any {
  if (target === null || target === undefined) return source;
  if (source === null || source === undefined) return target;
  if (typeof target !== "object" || typeof source !== "object") return source;
  if (Array.isArray(target) && Array.isArray(source)) return source; // arrays are overwritten
  
  const result = { ...target };
  for (const key of Object.keys(source)) {
    if (source[key] instanceof Object && key in target && target[key] instanceof Object && !Array.isArray(source[key]) && !Array.isArray(target[key])) {
      result[key] = deepMerge(target[key], source[key]);
    } else {
      result[key] = source[key];
    }
  }
  return result;
}

// ─── Helper: check if a registration request is past its deadline ─────────────
const getVendorFileUrl = (file: any) => {
  if (typeof file === "string" && /^https?:\/\//i.test(file)) return file;
  if (!file || typeof file !== "object") return null;
  return file.downloadURL || file.fileUrl || file.url || null;
};

async function syncVendorDocuments(tx: any, registrationRequestId: string, formData: any) {
  const uploadedFiles = formData?.uploadedFiles || {};
  const documentEntries = Object.entries(uploadedFiles)
    .map(([documentName, file]) => ({
      documentName,
      fileUrl: getVendorFileUrl(file),
    }))
    .filter((entry) => entry.fileUrl);

  await tx.vendorDocument.deleteMany({ where: { registrationRequestId } });

  for (const entry of documentEntries) {
    let documentType = await tx.vendorDocumentType.findFirst({
      where: { documentName: entry.documentName },
      select: { id: true },
    });

    if (!documentType) {
      documentType = await tx.vendorDocumentType.create({
        data: {
          documentName: entry.documentName,
          isMandatory: entry.documentName !== "NDA",
        },
        select: { id: true },
      });
    }

    await tx.vendorDocument.create({
      data: {
        registrationRequestId,
        documentTypeId: documentType.id,
        fileUrl: entry.fileUrl as string,
      },
    });
  }
}

function isDeadlinePassed(deadline: Date | null | undefined): boolean {
  if (!deadline) return false;
  // Compare using UTC date strings to ensure timezone independence
  const todayUTC = new Date().toISOString().split("T")[0] + "T00:00:00.000Z";
  const deadlineUTC = new Date(deadline).toISOString().split("T")[0] + "T00:00:00.000Z";
  return new Date(deadlineUTC) < new Date(todayUTC);
}

function hasMeaningfulDraftValue(value: any, vendorCompany?: string | null, vendorEmail?: string | null, key?: string): boolean {
  if (value === null || value === undefined) return false;
  if (["submittedAt", "status", "rejectionReason"].includes(key || "")) return false;

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return false;
    if (key === "legalName" && vendorCompany && trimmed === vendorCompany.trim()) return false;
    if (key === "email" && vendorEmail && trimmed.toLowerCase() === vendorEmail.trim().toLowerCase()) return false;
    return true;
  }

  if (typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) return value.some((item) => hasMeaningfulDraftValue(item, vendorCompany, vendorEmail));
  if (typeof value === "object") {
    return Object.entries(value).some(([childKey, childValue]) =>
      hasMeaningfulDraftValue(childValue, vendorCompany, vendorEmail, childKey)
    );
  }

  return false;
}

type ExpiryResolution = {
  expired: boolean;
  autoSubmitted: boolean;
  status?: string;
};

// ─── Helper: lock a request if past deadline and not already terminal ─────────
async function autoExpireIfNeeded(requestId: string): Promise<ExpiryResolution> {
  const reg = await prisma.vendorRegistrationRequest.findUnique({
    where: { id: requestId },
    select: { status: true, submissionDeadline: true, autoSubmittedAt: true, procurementRemarks: true, vendorCompany: true, vendorEmail: true },
  });
  if (!reg) return { expired: false, autoSubmitted: false };

  // Auto-submitted records are expired drafts under procurement review. Keep the
  // vendor-facing link locked until procurement resends it with a fresh deadline.
  if (reg.status === "SUBMITTED" && reg.autoSubmittedAt) {
    return { expired: true, autoSubmitted: true, status: reg.status };
  }
  
  // If already submitted manually, it's not an expiry case.
  if (reg.status === "SUBMITTED") return { expired: false, autoSubmitted: false, status: reg.status };
  
  // Terminal statuses (can't change these)
  const terminal = ["APPROVED", "REJECTED", "EXPIRED", "BLACKLISTED"];
  if (terminal.includes(reg.status)) {
    return { expired: reg.status === "EXPIRED", autoSubmitted: false, status: reg.status };
  }
  
  // Check if deadline has passed
  if (isDeadlinePassed(reg.submissionDeadline)) {
    const registrationData = await prisma.vendorRegistrationData.findUnique({
      where: { registrationRequestId: requestId },
      select: { formData: true },
    });
    const hasMeaningfulDraft = hasMeaningfulDraftValue(
      registrationData?.formData,
      reg.vendorCompany,
      reg.vendorEmail
    );
    const expiredOn = new Date().toLocaleDateString("en-IN");
    const expiryNote = hasMeaningfulDraft
      ? `[Auto-submitted due to form expiration on ${expiredOn}]`
      : `[Expired without vendor submission on ${expiredOn}]`;

    await prisma.vendorRegistrationRequest.update({
      where: { id: requestId },
      data: {
        status: hasMeaningfulDraft ? "SUBMITTED" : "EXPIRED",
        autoSubmittedAt: hasMeaningfulDraft ? new Date() : null,
        procurementRemarks: (reg.procurementRemarks || "") +
          (reg.procurementRemarks ? "\n" : "") +
          expiryNote,
      },
    });

    return {
      expired: true,
      autoSubmitted: hasMeaningfulDraft,
      status: hasMeaningfulDraft ? "SUBMITTED" : "EXPIRED",
    };
  }
  return { expired: false, autoSubmitted: false, status: reg.status };
}



/**
 * Save or update a draft of vendor registration form data.
 * Expects body: { formData: any }
 * requestId is the VendorRegistrationRequest.id (UUID)
 */
export const saveDraftRegistration = async (req: Request, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
  const requestId = Array.isArray(req.params.requestId) ? req.params.requestId[0] : req.params.requestId;
  const { formData, formToken } = req.body;

  console.log(`📝 saveDraftRegistration called for requestId: ${requestId}`);

  if (!formData) {
    return res.status(400).json({ success: false, message: "Please add formData in request body to continue." });
  }
  if (!isUUID(requestId)) {
    return res.status(400).json({ success: false, message: "Please check requestId format and try again." });
  }

  try {
    // Fetch current status before doing anything to prevent overwriting terminal states
    const existing = await db.vendorRegistrationRequest.findUnique({
      where: { id: requestId },
      select: { status: true, formToken: true, autoSubmittedAt: true },
    });

    if (!existing) {
      return res.status(404).json({ success: false, message: "We couldn't find vendor registration request. It may have been moved or removed." });
    }

    if (existing.formToken !== formToken) {
      return res.status(403).json({ success: false, message: "Invalid or missing form token" });
    }

    if (existing) {
      // Terminal statuses that cannot be modified (but SUBMITTED is OK if auto-submitted)
      const terminalStatuses = ["APPROVED", "REJECTED", "EXPIRED", "BLACKLISTED"];
      if (terminalStatuses.includes(existing.status)) {
        console.log(`🚫 Draft save blocked - registration ${requestId} is in terminal status: ${existing.status}`);
        return res.status(403).json({ success: false, message: `Cannot modify registration in ${existing.status} status.` });
      }
      
      // If SUBMITTED but NOT auto-submitted, it's been manually submitted so block editing
      if (existing.status === "SUBMITTED" && !existing.autoSubmittedAt) {
        console.log(`🚫 Draft save blocked - registration ${requestId} has been manually submitted`);
        return res.status(403).json({ success: false, message: `Cannot modify registration that has been submitted.` });
      }
    }

    // ── Expiry check and auto-submit if needed ─────────────────────────────────
    const expiry = await autoExpireIfNeeded(requestId);
    if (expiry.expired) {
      console.log(`⏰ Registration ${requestId} is expired. Form data has been auto-submitted for review.`);
      // Don't block the save - just inform that it's been auto-submitted
      return res.status(410).json({ 
        success: false, 
        expired: true, 
        autoSubmitted: expiry.autoSubmitted,
        message: expiry.autoSubmitted
          ? "This registration link has ended. Your saved form data has been automatically submitted for procurement review."
          : "This registration link has ended. No vendor submission was recorded. Please contact procurement."
      });
    }

    const existingData = await db.vendorRegistrationData.findUnique({
      where: { registrationRequestId: requestId || "" }
    });
    const mergedFormData = deepMerge(existingData?.formData || {}, formData);

    console.log(`📝 Upserting draft data for registration ${requestId}`);
    const draft = await prisma.$transaction(async (tx) => {
      const d = await tx.vendorRegistrationData.upsert({
        where: { registrationRequestId: requestId || "" },
        create: { registrationRequestId: requestId || "", formData: mergedFormData },
        update: { formData: mergedFormData },
      });
      await syncVendorEscalationContacts(tx as any, requestId || "", mergedFormData);
      return d;
    });
    console.log(`✅ Draft data saved`);

    // Update status to DRAFT if it was previously PENDING or something else, but NOT CORRECTION_REQUIRED
    if (existing?.status !== "DRAFT" && existing?.status !== "CORRECTION_REQUIRED") {
      console.log(`📝 Updating status to DRAFT for registration ${requestId}`);
      await db.vendorRegistrationRequest.update({
        where: { id: requestId },
        data: { status: "DRAFT" },
      });
      console.log(`✅ Status updated to DRAFT`);
    }

    // Touch updatedAt timestamp
    await db.vendorRegistrationRequest.update({
      where: { id: requestId },
      data: { updatedAt: new Date() },
    });

    return res.json({ success: true, data: draft });
  } catch (error) {
    console.error(`❌ Error saving draft registration for ${requestId}:`, error);
    return res.status(500).json({ success: false, message: "We couldn't save draft just now. Please try again.", error: error instanceof Error ? error.message : "Unknown error" });
  }
};

// PATCH endpoint to submit a vendor registration (finalize draft)
export const submitRegistration = async (req: Request, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
  const requestId = Array.isArray(req.params.requestId) ? req.params.requestId[0] : req.params.requestId;
  const { formData, formToken } = req.body;

  if (!requestId) {
    return res.status(400).json({ success: false, message: "Please add requestId to continue." });
  }
  if (!isUUID(requestId)) {
    return res.status(400).json({ success: false, message: "Please check requestId format and try again." });
  }

  try {
    const existing = await db.vendorRegistrationRequest.findUnique({
      where: { id: requestId },
      select: { status: true, formToken: true },
    });

    if (!existing) {
      return res.status(404).json({ success: false, message: "We couldn't find vendor registration request. It may have been moved or removed." });
    }

    if (existing) {
      const terminalStatuses = ["APPROVED", "REJECTED", "BLACKLISTED"];
      if (terminalStatuses.includes(existing.status)) {
        console.log(`🚫 Submit blocked - registration ${requestId} is in terminal status: ${existing.status}`);
        return res.status(403).json({ success: false, message: `Cannot modify registration in ${existing.status} status.` });
      }
    }

    if (existing.formToken !== formToken) {
      return res.status(403).json({ success: false, message: "Invalid or missing form token" });
    }
    // ── Expiry check ──────────────────────────────────────────────────────────
    const expiry = await autoExpireIfNeeded(requestId);
    if (expiry.expired) {
      console.log(`⏰ Submit blocked - registration ${requestId} is EXPIRED`);
      return res.status(410).json({
        success: false,
        expired: true,
        autoSubmitted: expiry.autoSubmitted,
        message: expiry.autoSubmitted
          ? "This registration link has ended. Your saved form data has been automatically submitted for procurement review."
          : "This registration link has ended. Please contact procurement."
      });
    }
    // Save the final form data snapshot
    if (formData) {
      console.log(`📝 Saving final form data for registration ${requestId}`);
      const existingData = await db.vendorRegistrationData.findUnique({
        where: { registrationRequestId: requestId }
      });
      const mergedFormData = deepMerge(existingData?.formData || {}, formData);

      await prisma.$transaction(async (tx) => {
        await tx.vendorRegistrationData.upsert({
          where: { registrationRequestId: requestId },
          create: { registrationRequestId: requestId, formData: mergedFormData },
          update: { formData: mergedFormData },
        });
        await syncVendorEscalationContacts(tx as any, requestId, mergedFormData);
        await syncVendorDocuments(tx as any, requestId, mergedFormData);
      });
    }

    // Update status to SUBMITTED
    const updated = await db.vendorRegistrationRequest.update({
      where: { id: requestId },
      data: { status: "SUBMITTED" },
    });
    console.log(`✅ Registration ${requestId} submitted`);

    return res.json({ success: true, data: updated });
  } catch (error) {
    console.error(`❌ Error submitting registration ${requestId}:`, error);
    return res.status(500).json({ success: false, message: "We couldn't submit registration just now. Please try again.", error: error instanceof Error ? error.message : "Unknown error" });
  }
};

export const getVendorRegistrationByRequestId = async (req: Request, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
  try {
    const requestIdRaw = req.params.requestId;
    const requestId = Array.isArray(requestIdRaw) ? requestIdRaw[0] : requestIdRaw;
    const formToken = req.query.token as string;

    if (!requestId) return res.status(400).json({ success: false, message: "Please add requestId to continue." });
    if (!isUUID(requestId)) return res.status(400).json({ success: false, message: "Please check requestId format and try again." });

    const registration = await db.vendorRegistrationRequest.findUnique({
      where: { id: requestId },
    });

    if (!registration) {
      return res.status(404).json({ success: false, message: "We couldn't find vendor registration request. It may have been moved or removed." });
    }

    if (registration.formToken !== formToken) {
      return res.status(403).json({ success: false, message: "Invalid or missing form token" });
    }

    // ── Auto-submit if deadline has passed ───────────────────────────────────
    const expiry = await autoExpireIfNeeded(requestId);
    if (expiry.expired) {
      // Fetch updated registration after auto-submit
      const updatedReg = await db.vendorRegistrationRequest.findUnique({
        where: { id: requestId },
      });
      
      return res.status(410).json({
        success: false,
        expired: true,
        autoSubmitted: expiry.autoSubmitted || (updatedReg?.autoSubmittedAt ? true : false),
        deadline: registration.submissionDeadline,
        vendorCompany: registration.vendorCompany,
        message: expiry.autoSubmitted || updatedReg?.autoSubmittedAt
          ? "This registration link has ended. Your saved form data has been automatically submitted for procurement review."
          : "This registration link has ended. Please contact procurement.",
      });
    }

    const registrationData = await db.vendorRegistrationData.findUnique({
      where: { registrationRequestId: requestId },
    });
    const escalationContacts = await getVendorEscalationContacts(prisma, requestId);

    return res.json({
      success: true,
      data: {
        request: registration,
        registrationData: withEscalationMatrix(registrationData, escalationContacts),
      },
    });
  } catch (error) {
    console.error("❌ Error fetching vendor registration by requestId:", error);
    return res.status(500).json({
      success: false,
      message: "We couldn't load vendor registration just now. Please try again in a moment.",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
};

export async function sweepExpiredVendorRegistrations(): Promise<{ checked: number; autoSubmitted: number; expired: number }> {
  const todayUTC = new Date();
  const todayUTCString = todayUTC.toISOString().split("T")[0] + "T00:00:00.000Z";

  const overdueRequests = await prisma.vendorRegistrationRequest.findMany({
    where: {
      status: { in: ["DRAFT", "PENDING", "IN_REVIEW", "CORRECTION_REQUIRED"] },
      submissionDeadline: { lt: new Date(todayUTCString) },
    },
    select: { id: true },
  });

  let autoSubmitted = 0;
  let expired = 0;

  for (const request of overdueRequests) {
    const expiry = await autoExpireIfNeeded(request.id);
    if (expiry.autoSubmitted) autoSubmitted += 1;
    else if (expiry.expired) expired += 1;
  }

  return { checked: overdueRequests.length, autoSubmitted, expired };
}

export const sweepExpiredForms = async (req: Request, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
  try {
    const result = await sweepExpiredVendorRegistrations();
    return res.json({
      success: true,
      message: `Processed ${result.checked} expired forms: ${result.autoSubmitted} auto-submitted, ${result.expired} marked expired.`,
      data: result,
    });
  } catch (error) {
    console.error("❌ Error sweeping expired forms:", error);
    return res.status(500).json({ success: false, message: "We couldn't sweep ended forms." });
  }
};

export const getOnboardingVendors = async (req: Request, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
  try {
    const vendors = await db.vendorRegistrationRequest.findMany({
      where: {
        status: {
          in: ["DRAFT", "SUBMITTED", "PENDING", "IN_REVIEW", "CORRECTION_REQUIRED", "EXPIRED", "APPROVED", "REJECTED", "BLACKLISTED"],
        },
      },
    });
    
    // Fetch related registration data separately
    const vendorsWithData = await Promise.all(vendors.map(async (v) => {
      const registrationData = await db.vendorRegistrationData.findUnique({
        where: { registrationRequestId: v.id },
      });
      const escalationContacts = await getVendorEscalationContacts(prisma, v.id);
      const documents = await db.vendorDocument.findMany({
        where: { registrationRequestId: v.id },
        include: { documentType: true },
      });
      return {
        ...v,
        registrationData: withEscalationMatrix(registrationData, escalationContacts),
        documents,
      };
    }));
    
    return res.json({ success: true, data: vendorsWithData });
  } catch (error) {
    console.error("❌ Error fetching onboarding vendors:", error);
    const errorMsg = error instanceof Error ? error.message : String(error);
    return res.status(500).json({ success: false, message: "We couldn't load vendors just now. Please try again in a moment.", error: errorMsg });
  }
};

// Reject a vendor registration
export const rejectVendor = async (req: Request, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
  const requestIdRaw = req.params.requestId;
  const requestId = Array.isArray(requestIdRaw) ? requestIdRaw[0] : requestIdRaw;
  const { rejectionReason, rejectedBy } = req.body;


  console.log(`📝 rejectVendor called for requestId: ${requestId}, reason: ${rejectionReason}, rejectedBy: ${rejectedBy}`);

  if (!rejectionReason) {
    return res.status(400).json({ success: false, message: "Please add rejection reason." });
  }

  if (!isUUID(requestId)) {
    return res.status(400).json({ success: false, message: "Please check requestId format and try again." });
  }

  try {
    const existing = await db.vendorRegistrationRequest.findUnique({
      where: { id: requestId },
      select: { status: true, vendorEmail: true, vendorCompany: true },
    });
    if (!existing) return res.status(404).json({ success: false, message: "We couldn't find vendor. It may have been moved or removed." });
    
    if (!["SUBMITTED", "PENDING", "IN_REVIEW", "CORRECTION_REQUIRED"].includes(existing.status)) {
      return res.status(400).json({ success: false, message: `Cannot reject vendor in ${existing.status} status.` });
    }

    const updated = await db.vendorRegistrationRequest.update({
      where: { id: requestId },
      data: {
        status: "REJECTED",
        rejectionReason,
        rejectedBy: rejectedBy || "Procurement Admin",
        rejectedAt: new Date(),
      },
    });
    
    console.log(`✅ Vendor ${requestId} rejected with reason: ${rejectionReason}`);
    await logVendorAction(requestId, 'REJECTED', rejectedBy || 'Procurement Admin', rejectionReason);
    return res.json({ success: true, data: updated });
  } catch (error) {
    console.error(`❌ Error rejecting vendor ${requestId}:`, error);
    return res.status(500).json({ success: false, message: "We couldn't reject vendor just now. Please try again.", error: error instanceof Error ? error.message : "Unknown error" });
  }
};

// Approve a vendor registration and create/update the Vendor master record
export const approveVendor = async (req: Request, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
  const requestIdRaw = req.params.requestId;
  const requestId = Array.isArray(requestIdRaw) ? requestIdRaw[0] : requestIdRaw;
  const { approvedBy } = req.body;

  console.log(`📝 approveVendor called for requestId: ${requestId}, approvedBy: ${approvedBy}`);

  if (!isUUID(requestId)) {
    return res.status(400).json({ success: false, message: "Please check requestId format and try again." });
  }

  try {
    const existing = await db.vendorRegistrationRequest.findUnique({
      where: { id: requestId },
      select: { status: true },
    });
    if (!existing) return res.status(404).json({ success: false, message: "We couldn't find vendor. It may have been moved or removed." });

    if (!["SUBMITTED", "PENDING", "IN_REVIEW", "APPROVED"].includes(existing.status)) {
      return res.status(400).json({ success: false, message: `Cannot approve vendor in ${existing.status} status.` });
    }

    // 1. Mark the registration request as APPROVED
    const updated = await db.vendorRegistrationRequest.update({
      where: { id: requestId },
      data: { 
        status: "APPROVED",
        approvedBy: approvedBy || "Procurement Admin",
        approvedAt: new Date()
      },
    });

    // 2. Pull the submitted form data to populate the Vendor master table
    const regData = await db.vendorRegistrationData.findUnique({
      where: { registrationRequestId: requestId },
    });

    const formData: any = regData?.formData ?? {};
    const companyProfile = formData?.companyProfile ?? {};

    const companyName =
      companyProfile?.legalName ||
      updated.vendorCompany ||
      "Unknown Vendor";
    const vendorCategory = formData?.category || "-";
    const gstNumber = companyProfile?.gstin || companyProfile?.gstNumber || "-";
    const contactPersonName = companyProfile?.contactPerson || "-";
    const contactDetails =
      companyProfile?.mobile || companyProfile?.email || updated.vendorEmail || "-";

    // 3. Check if vendor already exists (for re-approval scenario)
    const existingVendor = await db.vendor.findUnique({
      where: { createdFromRequestId: requestId },
    });

    let vendorMaster;
    if (existingVendor) {
      // Re-approval: update existing vendor
      vendorMaster = await db.vendor.update({
        where: { createdFromRequestId: requestId },
        data: {
          companyName,
          vendorCategory,
          gstNumber,
          contactPersonName,
          contactDetails,
        },
      });
    } else {
      // First-time approval: generate new vendor ID
      const vendorId = await generateNextVendorId();
      vendorMaster = await db.vendor.create({
        data: {
          vendorId,
          companyName,
          vendorCategory,
          gstNumber,
          contactPersonName,
          contactDetails,
          createdFromRequestId: requestId,
        },
      });
    }

    console.log(`✅ Vendor ${requestId} approved and master record upserted (vendorId: ${vendorMaster.vendorId})`);

    await logVendorAction(requestId, 'APPROVED', approvedBy || 'Procurement Admin', 'Vendor Approved');

    return res.json({ success: true, data: vendorMaster, registrationStatus: updated.status });
  } catch (error) {
    console.error(`❌ Error approving vendor ${requestId}:`, error);
    return res.status(500).json({ success: false, message: "We couldn't approve vendor just now. Please try again.", error: error instanceof Error ? error.message : "Unknown error" });
  }
};

// Re-approve a previously rejected vendor registration
export const reapproveVendor = async (req: Request, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
  const requestIdRaw = req.params.requestId;
  const requestId = Array.isArray(requestIdRaw) ? requestIdRaw[0] : requestIdRaw;
  const { reapprovalReason, approvedBy } = req.body;

  console.log(`📝 reapproveVendor called for requestId: ${requestId}, reapprovalReason: ${reapprovalReason}, approvedBy: ${approvedBy}`);

  if (!isUUID(requestId)) {
    return res.status(400).json({ success: false, message: "Please check requestId format and try again." });
  }

  try {
    const existing = await db.vendorRegistrationRequest.findUnique({
      where: { id: requestId },
      select: { status: true, procurementRemarks: true },
    });
    if (!existing) return res.status(404).json({ success: false, message: "We couldn't find vendor. It may have been moved or removed." });

    if (existing.status !== "REJECTED") {
      return res.status(400).json({ success: false, message: `Cannot reapprove vendor in ${existing.status} status. Only rejected vendors can be reapproved.` });
    }

    // Append reapproval reason to procurementRemarks
    const existingRemarks = existing.procurementRemarks ? existing.procurementRemarks + '\n' : '';
    const newRemarks = `${existingRemarks}[Re-approved by ${approvedBy || "Admin"}]: ${reapprovalReason || "No reason provided"}`;

    // 1. Mark the registration request as APPROVED
    const updated = await db.vendorRegistrationRequest.update({
      where: { id: requestId },
      data: { 
        status: "APPROVED",
        approvedBy: approvedBy || "Procurement Admin",
        approvedAt: new Date(),
        procurementRemarks: newRemarks
      },
    });

    // 2. Pull the submitted form data to populate the Vendor master table
    const regData = await db.vendorRegistrationData.findUnique({
      where: { registrationRequestId: requestId },
    });

    const formData: any = regData?.formData ?? {};
    const companyProfile = formData?.companyProfile ?? {};

    const companyName =
      companyProfile?.legalName ||
      updated.vendorCompany ||
      "Unknown Vendor";
    const vendorCategory = formData?.category || "-";
    const gstNumber = companyProfile?.gstin || companyProfile?.gstNumber || "-";
    const contactPersonName = companyProfile?.contactPerson || "-";
    const contactDetails =
      companyProfile?.mobile || companyProfile?.email || updated.vendorEmail || "-";

    // 3. Check if vendor already exists
    const existingVendor = await db.vendor.findUnique({
      where: { createdFromRequestId: requestId },
    });

    let vendorMaster;
    if (existingVendor) {
      // Re-approval: update existing vendor
      vendorMaster = await db.vendor.update({
        where: { createdFromRequestId: requestId },
        data: {
          companyName,
          vendorCategory,
          gstNumber,
          contactPersonName,
          contactDetails,
          status: "ACTIVE"
        },
      });
    } else {
      // Create new vendor if they don't exist yet
      const { generateNextVendorId } = await import("../utils/vendorSequence");
      const vendorId = await generateNextVendorId();
      vendorMaster = await db.vendor.create({
        data: {
          vendorId,
          companyName,
          vendorCategory,
          gstNumber,
          contactPersonName,
          contactDetails,
          createdFromRequestId: requestId,
        },
      });
    }

    console.log(`✅ Vendor ${requestId} re-approved successfully, assigned to Vendor ID ${vendorMaster.vendorId}`);
    return res.json({ success: true, data: vendorMaster, registrationStatus: updated.status });
  } catch (error) {
    console.error(`❌ Error reapproving vendor ${requestId}:`, error);
    return res.status(500).json({ success: false, message: "We couldn't reapprove vendor.", error: error instanceof Error ? error.message : "Unknown error" });
  }
};

// Request correction from vendor
export const requestCorrectionFromVendor = async (req: Request, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;


  const requestIdRaw = req.params.requestId;
  const requestId = Array.isArray(requestIdRaw) ? requestIdRaw[0] : requestIdRaw;
  const { correctionReason, vendorEmail } = req.body;


  console.log(`📝 requestCorrectionFromVendor called for requestId: ${requestId}, reason: ${correctionReason}`);

  if (!isUUID(requestId)) {
    return res.status(400).json({ success: false, message: "Please check requestId format and try again." });
  }

  if (!correctionReason) {
    return res.status(400).json({ success: false, message: "Please add correction reason." });
  }

  try {
    const existing = await db.vendorRegistrationRequest.findUnique({
      where: { id: requestId },
      select: { status: true },
    });
    if (!existing) return res.status(404).json({ success: false, message: "We couldn't find vendor. It may have been moved or removed." });

    if (!["SUBMITTED", "PENDING", "IN_REVIEW", "CORRECTION_REQUIRED"].includes(existing.status)) {
      return res.status(400).json({ success: false, message: `Cannot request correction for vendor in ${existing.status} status.` });
    }

    // Update vendor status in database
    const updated = await db.vendorRegistrationRequest.update({
      where: { id: requestId },
      data: {
        status: "CORRECTION_REQUIRED",
        procurementRemarks: correctionReason,
      },
    });
    console.log(`✅ Vendor ${requestId} marked as CORRECTION_REQUIRED`);

    // Send email to vendor about correction request
    const finalVendorEmail = vendorEmail || updated.vendorEmail;
    const companyName = updated.vendorCompany || "Vendor";
    const deadlineStr = updated.submissionDeadline
      ? new Date(updated.submissionDeadline).toLocaleDateString('en-IN', { 
          year: 'numeric',
          month: 'long',
          day: 'numeric'
        })
      : "TBD";
    
    // Build registration link so vendor can re-open their form
    const origin = req.get("origin") || process.env.CLIENT_URL || "http://localhost:5173";
    const registrationLink = updated.registrationLink
      ? updated.registrationLink
      : `${origin}/vendor-registration?requestId=${requestId}&token=${updated.formToken}`;

    if (finalVendorEmail) {
      try {
        await sendVendorRegistrationRevisionEmail(
          finalVendorEmail,
          companyName,
          deadlineStr,
          registrationLink,
          correctionReason
        );
        console.log(`📧 ✅ Correction email sent to ${finalVendorEmail}`);
      } catch (emailError) {
        console.error(`⚠️ Warning: Failed to send correction email to ${finalVendorEmail}:`, emailError);
        // Don't fail the request if email fails - the database update was successful
      }
    } else {
      console.warn(`⚠️ Warning: No vendor email found for requestId ${requestId}`);
    }

    await logVendorAction(requestId, 'CORRECTION_REQUIRED', (req as any).user?.email || 'Procurement Admin', correctionReason);
    return res.json({ success: true, data: updated, message: "Vendor marked for correction request and notified via email" });
  } catch (error) {
    console.error(`❌ Error requesting correction from vendor ${requestId}:`, error);
    return res.status(500).json({ success: false, message: "We couldn't request correction.", error: error instanceof Error ? error.message : "Unknown error" });
  }
};

// Update vendor master record (admin edit of approved vendor data)
export const updateVendorMasterRecord = async (req: Request, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
  const requestIdRaw = req.params.requestId;
  const requestId = Array.isArray(requestIdRaw) ? requestIdRaw[0] : requestIdRaw;
  const { formData } = req.body;

  console.log(`📝 updateVendorMasterRecord called for requestId: ${requestId}`);

  if (!isUUID(requestId)) {
    return res.status(400).json({ success: false, message: "Please check requestId format and try again." });
  }
  if (!formData) {
    return res.status(400).json({ success: false, message: "Please add formData in request body to continue." });
  }

  try {
    // Verify the vendor registration request exists and is APPROVED
    const registration = await db.vendorRegistrationRequest.findUnique({
      where: { id: requestId },
    });

    if (!registration) {
      return res.status(404).json({ success: false, message: "We couldn't find vendor record. It may have been moved or removed." });
    }

    if (registration.status !== "APPROVED") {
      return res.status(400).json({ success: false, message: "Cannot edit master record for a vendor that is not APPROVED." });
    }

    // Upsert the form data (master record edit)
    const existingData = await db.vendorRegistrationData.findUnique({
      where: { registrationRequestId: requestId }
    });
    const mergedFormData = deepMerge(existingData?.formData || {}, formData);

    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.vendorRegistrationData.upsert({
        where: { registrationRequestId: requestId },
        create: { registrationRequestId: requestId, formData: mergedFormData },
        update: { formData: mergedFormData },
      });
      await syncVendorEscalationContacts(tx as any, requestId, mergedFormData);
      await syncVendorDocuments(tx as any, requestId, mergedFormData);
      return u;
    });

    // Sync the Vendor master table with the updated form data
    const companyProfile = (mergedFormData as any)?.companyProfile ?? {};
    const companyName = companyProfile?.legalName || (registration as any).vendorCompany || "Unknown Vendor";
    const vendorCategory = (formData as any)?.category || "-";
    const gstNumber = companyProfile?.gstin || companyProfile?.gstNumber || "-";
    const contactPersonName = companyProfile?.contactPerson || "-";
    const contactDetails = companyProfile?.mobile || companyProfile?.email || registration.vendorEmail || "-";

    // Check if vendor exists, if not create with new ID
    const existingVendor = await db.vendor.findUnique({
      where: { createdFromRequestId: requestId },
    });

    if (existingVendor) {
      // Update existing vendor
      await db.vendor.update({
        where: { createdFromRequestId: requestId },
        data: {
          companyName,
          vendorCategory,
          gstNumber,
          contactPersonName,
          contactDetails,
        },
      });
    } else {
      // Create new vendor with sequential ID
      const vendorId = await generateNextVendorId();
      await db.vendor.create({
        data: {
          vendorId,
          companyName,
          vendorCategory,
          gstNumber,
          contactPersonName,
          contactDetails,
          createdFromRequestId: requestId,
        },
      });
    }

    // Touch updatedAt on the request record
    await db.vendorRegistrationRequest.update({
      where: { id: requestId },
      data: { updatedAt: new Date() },
    });

    console.log(`✅ Vendor master record updated for ${requestId}`);
    return res.json({ success: true, data: updated });
  } catch (error) {
    console.error(`❌ Error updating vendor master record ${requestId}:`, error);
    return res.status(500).json({
      success: false,
      message: "We couldn't update vendor master record just now. Please try again.",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
};

// GET all Vendor master records
export const getVendorMasters = async (req: Request, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const search = (req.query.search as string) || "";
    const category = (req.query.category as string) || "All";
    const type = (req.query.type as string) || "All";
    const city = (req.query.city as string) || "All";

    // 1. Build DB Where Clause (for fields present in the Vendor model)
    const whereClause: any = { status: { not: "BLACKLISTED" } };

    if (search) {
      // Note: Frontend searches against a formatted vendorId (e.g., 'V-A1B2C3'), 
      // but in DB it's a UUID. We'll search by the other fields in DB, 
      // and do a secondary filter for vendorId in memory.
      whereClause.OR = [
        { companyName: { contains: search, mode: "insensitive" } },
        { gstNumber: { contains: search, mode: "insensitive" } },
        { contactPersonName: { contains: search, mode: "insensitive" } },
      ];
    }

    // 2. Fetch from DB (fetch all matching search term, do exact filters in memory to get full filter lists)
    const vendors = await db.vendor.findMany({
      where: whereClause,
      orderBy: { createdAt: "asc" },
      include: {
        createdFromRequest: {
          select: {
            id: true,
            vendorEmail: true,
            registrationLink: true,
            formToken: true,
            registrationData: {
              select: { formData: true },
            },
            documents: {
              include: { documentType: true },
            },
          },
        },
      },
    });

    // 3. Extract unique filters dynamically
    const availableCategories = new Set<string>();
    const availableTypes = new Set<string>();
    const availableCities = new Set<string>();

    vendors.forEach((v: any) => {
      const formData = v.createdFromRequest?.registrationData?.formData || {};
      const companyProfile = formData.companyProfile || {};
      
      const vendorCategory = v.vendorCategory || "-";
      const vendorType = formData.natureOfBusiness?.primaryBusiness || "-";
      const vendorCity = formData.city || companyProfile.city || "-";

      if (vendorCategory && vendorCategory !== "-") availableCategories.add(vendorCategory);
      if (vendorType && vendorType !== "-") availableTypes.add(vendorType);
      if (vendorCity && vendorCity !== "-") availableCities.add(vendorCity);
    });

    const availableFilters = {
      categories: Array.from(availableCategories).sort(),
      types: Array.from(availableTypes).sort(),
      cities: Array.from(availableCities).sort(),
    };

    // 4. In-memory filtering for JSON-nested fields (type, city), category, & vendorId search
    const filteredVendors = vendors.filter((v: any) => {
      const formData = v.createdFromRequest?.registrationData?.formData || {};
      const companyProfile = formData.companyProfile || {};
      
      const vendorCategory = v.vendorCategory || "-";
      const vendorType = formData.natureOfBusiness?.primaryBusiness || "-";
      const vendorCity = formData.city || companyProfile.city || "-";
      const formattedVendorId = `V-${v.vendorId.slice(-6).toUpperCase()}`;

      // Check specific search match against vendorId if a search string is active
      if (search && !whereClause.OR.some((cond: any) => 
          Object.keys(cond).some(key => String(v[key]).toLowerCase().includes(search.toLowerCase()))
      )) {
        if (!formattedVendorId.toLowerCase().includes(search.toLowerCase())) {
          return false;
        }
      }

      if (category !== "All" && vendorCategory !== category) return false;
      if (type !== "All" && vendorType !== type) return false;
      if (city !== "All" && vendorCity !== city) return false;
      return true;
    });

    // 5. Pagination
    const total = filteredVendors.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const paginatedVendors = filteredVendors.slice((page - 1) * limit, page * limit);

    return res.json({ 
      success: true, 
      data: paginatedVendors,
      availableFilters,
      total,
      page,
      totalPages
    });
  } catch (error) {
    console.error("❌ Error fetching vendor masters:", error);
    return res.status(500).json({
      success: false,
      message: "We couldn't load vendor masters just now. Please try again in a moment.",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
};

// GET all blacklisted vendor registrations
export const getBlacklistedVendors = async (req: Request, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
  try {
    const blacklisted = await db.vendorRegistrationRequest.findMany({
      where: { status: "BLACKLISTED" },
      orderBy: { blacklistedAt: "desc" },
    });
    
    // Fetch related registration data
    const vendorsWithData = await Promise.all(blacklisted.map(async (v) => {
      const registrationData = await db.vendorRegistrationData.findUnique({
        where: { registrationRequestId: v.id },
      });
      const escalationContacts = await getVendorEscalationContacts(prisma, v.id);
      return {
        ...v,
        registrationData: withEscalationMatrix(registrationData, escalationContacts),
      };
    }));
    
    return res.json({ success: true, data: vendorsWithData });
  } catch (error) {
    console.error("❌ Error fetching blacklisted vendors:", error);
    return res.status(500).json({
      success: false,
      message: "We couldn't load blacklisted vendors just now. Please try again in a moment.",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
};

// Blacklist a vendor permanently
export const blacklistVendor = async (req: Request, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
  const requestIdRaw = req.params.requestId;
  const requestId = Array.isArray(requestIdRaw) ? requestIdRaw[0] : requestIdRaw;
  const { blacklistReason } = req.body;

  console.log(`📝 blacklistVendor called for requestId: ${requestId}, reason: ${blacklistReason}`);

  if (!blacklistReason || !String(blacklistReason).trim()) {
    return res.status(400).json({ success: false, message: "Please add blacklist reason." });
  }

  if (!isUUID(requestId)) {
    return res.status(400).json({ success: false, message: "Please check requestId format and try again." });
  }

  try {
    const existing = await db.vendorRegistrationRequest.findUnique({ where: { id: requestId } });
    if (!existing) return res.status(404).json({ success: false, message: "We couldn't find vendor. It may have been moved or removed." });

    const updated = await db.vendorRegistrationRequest.update({
      where: { id: requestId },
      data: {
        status: "BLACKLISTED",
        blacklistReason,
        blacklistedBy: "Procurement Admin",
        blacklistedAt: new Date(),
      },
    });

    // Also update the Vendor master record if it exists
    await db.vendor.updateMany({
      where: { createdFromRequestId: requestId },
      data: { status: "BLACKLISTED" },
    });

    console.log(`✅ Vendor ${requestId} blacklisted`);
    await logVendorAction(requestId, 'BLACKLISTED', (req as any).body?.blacklistedBy || 'Procurement Admin', blacklistReason);
    return res.json({ success: true, data: updated });
  } catch (error) {
    console.error(`❌ Error blacklisting vendor ${requestId}:`, error);
    return res.status(500).json({
      success: false,
      message: "We couldn't set aside vendor.",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
};
export const resendVendorLink = async (req: Request, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
  try {
    const {
      vendorEmail,
      vendorCompany,
      deadline,
      link,
      requestId,
      reason,
      sendEmail,
    } = req.body;
    const origin = req.get("origin") || process.env.CLIENT_URL || "http://localhost:5173";

    console.log("📝 resendVendorLink called:", { vendorEmail, vendorCompany, requestId });

    // Validate deadline if provided and normalize to Date
    let parsedDeadline: Date | null = null;
    if (deadline) {
      const d = new Date(deadline);
      if (isNaN(d.getTime())) {
        return res.status(400).json({ success: false, message: "Please check deadline format. Expected YYYY-MM-DD and try again." });
      }
      parsedDeadline = d;
    }

    if (!requestId || !vendorEmail || !link) {
      return res.status(400).json({ success: false, message: "Please add required fields: requestId, vendorEmail, link to continue." });
    }

    if (!isUUID(requestId)) {
      return res.status(400).json({ success: false, message: "Please check requestId format and try again." });
    }

    const registration: any = await db.vendorRegistrationRequest.findUnique({ where: { id: requestId } });
    if (!registration) {
      return res.status(404).json({ success: false, message: "We couldn't find vendor registration request. It may have been moved or removed." });
    }

    if (registration.status === "BLACKLISTED") {
      return res.status(403).json({ success: false, message: "Cannot resend link to a blacklisted vendor." });
    }

    if (registration.status === "APPROVED") {
      return res.status(403).json({ success: false, message: "Cannot resend link to an already approved vendor." });
    }

    const finalLink = link;

    await db.vendorRegistrationRequest.update({
      where: { id: registration.id },
      data: {
        vendorEmail,
        vendorCompany: vendorCompany || registration.vendorCompany,
        procurementRemarks: reason || null,
        registrationLink: finalLink,
        // Set to CORRECTION_REQUIRED if previously SUBMITTED, otherwise reset to PENDING if EXPIRED/REJECTED
        status: registration.status === "SUBMITTED" 
          ? "CORRECTION_REQUIRED" 
          : (["EXPIRED", "REJECTED"].includes(registration.status) ? "PENDING" : registration.status),
        submissionDeadline: parsedDeadline ? parsedDeadline : registration.submissionDeadline,
        autoSubmittedAt: null,
        updatedAt: new Date(),
      },
    });

    let emailResult = true;
    if (sendEmail !== false) {
      emailResult = await sendVendorRegistrationRevisionEmail(
        vendorEmail,
        vendorCompany || registration.vendorCompany || "Vendor",
        (parsedDeadline ? parsedDeadline.toISOString().split("T")[0] : registration.submissionDeadline?.toISOString().split("T")[0] || ""),
        finalLink,
        reason || "Please review the requested revisions and resubmit the same registration form."
      );
    }

    if (!emailResult) {
      return res.status(500).json({ success: false, message: "Failed to send vendor registration link" });
    }

    return res.status(200).json({
      success: true,
      message: `Vendor registration revision sent to ${vendorEmail}`,
      data: {
        link: finalLink,
        requestId: registration.id,
        formToken: registration.formToken,
      },
    });
  } catch (error) {
    console.error("❌ Error in resendVendorLink:", error);
    return res.status(500).json({ success: false, message: "Server problem while resending vendor link.", error: error instanceof Error ? error.message : "Unknown error" });
  }
};


// --- AUDIT LOG HELPER ---
export const logVendorAction = async (requestId: string, action: string, actor: string, remarks?: string, metadata?: any) => {
  try {
    await prisma.vendorAuditLog.create({
      data: { registrationRequestId: requestId, action, actor, remarks, metadata }
    });
  } catch (err) {
    console.error('Failed to log vendor action:', err);
  }
};

export const getVendorAuditLogs = async (req: Request, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
  try {
    const { requestId } = req.params;
    const logs = await db.vendorAuditLog.findMany({
      where: { registrationRequestId: String(requestId) },
      orderBy: { createdAt: 'desc' }
    });
    res.status(200).json({ success: true, data: logs });
  } catch (error) {
    console.error('Error fetching audit logs:', error);
    res.status(500).json({ success: false, error: 'We couldn\'t load logs just now. Please try again in a moment.' });
  }
};

export const getAllVendorAuditLogs = async (req: Request, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
  try {
    const logs = await db.vendorAuditLog.findMany({
      orderBy: { createdAt: 'desc' },
      include: { registrationRequest: { select: { vendorCompany: true, vendorEmail: true } } }
    });
    res.status(200).json({ success: true, data: logs });
  } catch (error) {
    console.error('Error fetching all audit logs:', error);
    res.status(500).json({ success: false, error: 'We couldn\'t load logs just now. Please try again in a moment.' });
  }
};
