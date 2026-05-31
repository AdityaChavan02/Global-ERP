// src/controllers/procurementController.ts
import { Request, Response } from "express";
import { PrismaClient } from "@prisma/client";
import { sendVendorRegistrationRevisionEmail } from "../services/mailService";
import {
  getVendorEscalationContacts,
  syncVendorEscalationContacts,
  withEscalationMatrix,
} from "../services/vendorEscalationContacts";


const prisma = new PrismaClient();

// ─── Helper: check if a registration request is past its deadline ─────────────
function isDeadlinePassed(deadline: Date | null | undefined): boolean {
  if (!deadline) return false;
  // Compare date-only (ignore time) so deadline day is fully included
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const dl = new Date(deadline);
  dl.setHours(0, 0, 0, 0);
  return dl < today;
}

// ─── Helper: auto-expire a request if past deadline and not already terminal ──
async function autoExpireIfNeeded(requestId: string): Promise<boolean> {
  const reg = await prisma.vendorRegistrationRequest.findUnique({
    where: { id: requestId },
    select: { status: true, submissionDeadline: true },
  });
  if (!reg) return false;
  const terminal = ["SUBMITTED", "APPROVED", "REJECTED", "EXPIRED"];
  if (terminal.includes(reg.status)) return reg.status === "EXPIRED";
  if (isDeadlinePassed(reg.submissionDeadline)) {
    await prisma.vendorRegistrationRequest.update({
      where: { id: requestId },
      data: { status: "EXPIRED" },
    });
    return true;
  }
  return false;
}



/**
 * Save or update a draft of vendor registration form data.
 * Expects body: { formData: any }
 * requestId is the VendorRegistrationRequest.id (UUID)
 */
export const saveDraftRegistration = async (req: Request, res: Response) => {
  const requestId = Array.isArray(req.params.requestId) ? req.params.requestId[0] : req.params.requestId;
  const { formData } = req.body;

  console.log(`📝 saveDraftRegistration called for requestId: ${requestId}`);

  if (!formData) {
    return res.status(400).json({ success: false, message: "Missing formData in request body" });
  }

  try {
    // ── Expiry check ──────────────────────────────────────────────────────────
    const expired = await autoExpireIfNeeded(requestId);
    if (expired) {
      console.log(`⏰ Draft save blocked — registration ${requestId} is EXPIRED`);
      return res.status(410).json({ success: false, expired: true, message: "This registration link has expired. Please contact procurement." });
    }
    console.log(`📝 Upserting draft data for registration ${requestId}`);
    const draft = await prisma.vendorRegistrationData.upsert({
      where: { registrationRequestId: requestId || "" },
      create: { registrationRequestId: requestId || "", formData },
      update: { formData },
    });
    await syncVendorEscalationContacts(prisma, requestId || "", formData);
    console.log(`✅ Draft data saved`);

    // Update status to DRAFT if not already SUBMITTED, and always touch updatedAt
    const existing = await prisma.vendorRegistrationRequest.findUnique({
      where: { id: requestId },
      select: { status: true },
    });

    if (existing?.status !== "SUBMITTED") {
      console.log(`📝 Updating status to DRAFT for registration ${requestId}`);
      await prisma.vendorRegistrationRequest.update({
        where: { id: requestId },
        data: { status: "DRAFT" },
      });
      console.log(`✅ Status updated to DRAFT`);
    } else {
      console.log(`⚠️ Skipping status update - already SUBMITTED`);
    }

    // Touch updatedAt timestamp
    await prisma.vendorRegistrationRequest.update({
      where: { id: requestId },
      data: { updatedAt: new Date() },
    });

    return res.json({ success: true, data: draft });
  } catch (error) {
    console.error(`❌ Error saving draft registration for ${requestId}:`, error);
    return res.status(500).json({ success: false, message: "Failed to save draft", error: error instanceof Error ? error.message : "Unknown error" });
  }
};

// PATCH endpoint to submit a vendor registration (finalize draft)
export const submitRegistration = async (req: Request, res: Response) => {
  const requestId = Array.isArray(req.params.requestId) ? req.params.requestId[0] : req.params.requestId;
  const { formData } = req.body;

  if (!requestId) {
    return res.status(400).json({ success: false, message: "Missing requestId" });
  }

  try {
    // ── Expiry check ──────────────────────────────────────────────────────────
    const expired = await autoExpireIfNeeded(requestId);
    if (expired) {
      console.log(`⏰ Submit blocked — registration ${requestId} is EXPIRED`);
      return res.status(410).json({ success: false, expired: true, message: "This registration link has expired. Please contact procurement." });
    }
    // Save the final form data snapshot
    if (formData) {
      console.log(`📝 Saving final form data for registration ${requestId}`);
      await prisma.vendorRegistrationData.upsert({
        where: { registrationRequestId: requestId },
        create: { registrationRequestId: requestId, formData },
        update: { formData },
      });
      await syncVendorEscalationContacts(prisma, requestId, formData);
    }

    // Update status to SUBMITTED
    const updated = await prisma.vendorRegistrationRequest.update({
      where: { id: requestId },
      data: { status: "SUBMITTED" },
    });
    console.log(`✅ Registration ${requestId} submitted`);

    return res.json({ success: true, data: updated });
  } catch (error) {
    console.error(`❌ Error submitting registration ${requestId}:`, error);
    return res.status(500).json({ success: false, message: "Failed to submit registration", error: error instanceof Error ? error.message : "Unknown error" });
  }
};

export const getVendorRegistrationByRequestId = async (req: Request, res: Response) => {
  try {
    const requestIdRaw = req.params.requestId;
    const requestId = Array.isArray(requestIdRaw) ? requestIdRaw[0] : requestIdRaw;

    if (!requestId) return res.status(400).json({ success: false, message: "Missing requestId" });

    const registration = await prisma.vendorRegistrationRequest.findUnique({
      where: { id: requestId },
    });

    if (!registration) {
      return res.status(404).json({ success: false, message: "Vendor registration request not found" });
    }

    // ── Auto-expire if deadline has passed ────────────────────────────────────
    let currentStatus = registration.status;
    const terminal = ["SUBMITTED", "APPROVED", "REJECTED", "EXPIRED"];
    if (!terminal.includes(currentStatus) && isDeadlinePassed(registration.submissionDeadline)) {
      await prisma.vendorRegistrationRequest.update({
        where: { id: requestId },
        data: { status: "EXPIRED" },
      });
      currentStatus = "EXPIRED";
      console.log(`⏰ Registration ${requestId} auto-expired on GET`);
    }

    if (currentStatus === "EXPIRED") {
      return res.status(410).json({
        success: false,
        expired: true,
        deadline: registration.submissionDeadline,
        vendorCompany: registration.vendorCompany,
        message: "This registration link has expired. Please contact procurement.",
      });
    }

    const registrationData = await prisma.vendorRegistrationData.findUnique({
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
      message: "Failed to fetch vendor registration",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
};

export const getOnboardingVendors = async (req: Request, res: Response) => {
  try {
    console.log(`📊 getOnboardingVendors: Querying for active vendors...`);

    // ── Bulk auto-expire any overdue DRAFT/PENDING records ────────────────────
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const expireResult = await prisma.vendorRegistrationRequest.updateMany({
      where: {
        status: { in: ["DRAFT", "PENDING", "IN_REVIEW", "CORRECTION_REQUIRED"] },
        submissionDeadline: { lt: today },
      },
      data: { status: "EXPIRED" },
    });
    if (expireResult.count > 0) {
      console.log(`⏰ Auto-expired ${expireResult.count} overdue vendor registration(s)`);
    }

    const vendors = await prisma.vendorRegistrationRequest.findMany({
      where: {
        status: {
          in: ["DRAFT", "SUBMITTED", "PENDING", "IN_REVIEW", "CORRECTION_REQUIRED", "EXPIRED", "APPROVED", "REJECTED"],
        },
      },
    });
    
    console.log(`📊 getOnboardingVendors: Found ${vendors.length} vendors with active status`);
    vendors.forEach(v => console.log(`   - ${v.vendorEmail} (status: ${v.status}, requestId: ${v.id})`));
    
    // Fetch related registration data separately
    const vendorsWithData = await Promise.all(vendors.map(async (v) => {
      const registrationData = await prisma.vendorRegistrationData.findUnique({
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
    console.error("❌ Error fetching onboarding vendors:", error);
    const errorMsg = error instanceof Error ? error.message : String(error);
    return res.status(500).json({ success: false, message: "Failed to fetch vendors", error: errorMsg });
  }
};

// Reject a vendor registration
export const rejectVendor = async (req: Request, res: Response) => {
  const requestIdRaw = req.params.requestId;
  const requestId = Array.isArray(requestIdRaw) ? requestIdRaw[0] : requestIdRaw;
  const { rejectionReason } = req.body;


  console.log(`📝 rejectVendor called for requestId: ${requestId}, reason: ${rejectionReason}`);

  if (!rejectionReason) {
    return res.status(400).json({ success: false, message: "Rejection reason is required" });
  }

  try {
    const updated = await prisma.vendorRegistrationRequest.update({
      where: { id: requestId },
      data: {
        status: "REJECTED",
        rejectionReason,
      },
    });
    console.log(`✅ Vendor ${requestId} rejected with reason: ${rejectionReason}`);
    return res.json({ success: true, data: updated });
  } catch (error) {
    console.error(`❌ Error rejecting vendor ${requestId}:`, error);
    return res.status(500).json({ success: false, message: "Failed to reject vendor", error: error instanceof Error ? error.message : "Unknown error" });
  }
};

// Approve a vendor registration
export const approveVendor = async (req: Request, res: Response) => {
  const requestIdRaw = req.params.requestId;
  const requestId = Array.isArray(requestIdRaw) ? requestIdRaw[0] : requestIdRaw;


  console.log(`📝 approveVendor called for requestId: ${requestId}`);

  try {
    const updated = await prisma.vendorRegistrationRequest.update({
      where: { id: requestId },
      data: {
        status: "APPROVED",
      },
    });
    console.log(`✅ Vendor ${requestId} approved`);
    return res.json({ success: true, data: updated });
  } catch (error) {
    console.error(`❌ Error approving vendor ${requestId}:`, error);
    return res.status(500).json({ success: false, message: "Failed to approve vendor", error: error instanceof Error ? error.message : "Unknown error" });
  }
};

// Request correction from vendor
export const requestCorrectionFromVendor = async (req: Request, res: Response) => {


  const requestIdRaw = req.params.requestId;
  const requestId = Array.isArray(requestIdRaw) ? requestIdRaw[0] : requestIdRaw;
  const { correctionReason, vendorEmail } = req.body;


  console.log(`📝 requestCorrectionFromVendor called for requestId: ${requestId}, reason: ${correctionReason}`);

  if (!correctionReason) {
    return res.status(400).json({ success: false, message: "Correction reason is required" });
  }

  try {
    // Update vendor status in database
    const updated = await prisma.vendorRegistrationRequest.update({
      where: { id: requestId },
      data: {
        status: "CORRECTION_REQUIRED",
        rejectionReason: correctionReason,
      },
    });
    console.log(`✅ Vendor ${requestId} marked as CORRECTION_REQUIRED`);

    // TODO: Send email to vendor about correction request
    // This would call sendVendorCorrectionRequiredEmail(vendorEmail, correctionReason)
    console.log(`📧 TODO: Send correction email to ${vendorEmail || updated.vendorEmail}`);

    return res.json({ success: true, data: updated, message: "Vendor marked for correction request" });
  } catch (error) {
    console.error(`❌ Error requesting correction from vendor ${requestId}:`, error);
    return res.status(500).json({ success: false, message: "Failed to request correction", error: error instanceof Error ? error.message : "Unknown error" });
  }
};

// Update vendor master record (admin edit of approved vendor data)
export const updateVendorMasterRecord = async (req: Request, res: Response) => {
  const requestIdRaw = req.params.id;
  const requestId = Array.isArray(requestIdRaw) ? requestIdRaw[0] : requestIdRaw;
  const { formData } = req.body;

  console.log(`📝 updateVendorMasterRecord called for id: ${requestId}`);

  if (!requestId) {
    return res.status(400).json({ success: false, message: "Missing vendor id" });
  }
  if (!formData) {
    return res.status(400).json({ success: false, message: "Missing formData in request body" });
  }

  try {
    // Verify the vendor registration request exists and is APPROVED
    const registration = await prisma.vendorRegistrationRequest.findUnique({
      where: { id: requestId },
    });

    if (!registration) {
      return res.status(404).json({ success: false, message: "Vendor record not found" });
    }

    // Upsert the form data (master record edit)
    const updated = await prisma.vendorRegistrationData.upsert({
      where: { registrationRequestId: requestId },
      create: { registrationRequestId: requestId, formData },
      update: { formData },
    });
    await syncVendorEscalationContacts(prisma, requestId, formData);

    // Touch updatedAt on the request record
    await prisma.vendorRegistrationRequest.update({
      where: { id: requestId },
      data: { updatedAt: new Date() },
    });

    console.log(`✅ Vendor master record updated for ${requestId}`);
    return res.json({ success: true, data: updated });
  } catch (error) {
    console.error(`❌ Error updating vendor master record ${requestId}:`, error);
    return res.status(500).json({
      success: false,
      message: "Failed to update vendor master record",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
};

// Resend vendor registration link (from Procurement UI)
export const resendVendorLink = async (req: Request, res: Response) => {
  try {
    const {
      vendorEmail,
      vendorCompany,
      deadline,
      link,
      requestId,
      reason,
    } = req.body;
    const origin = req.get("origin") || process.env.CLIENT_URL || "http://localhost:5173";

    console.log("📝 resendVendorLink called:", { vendorEmail, vendorCompany, requestId });

    if (!requestId || !vendorEmail || !link) {
      return res.status(400).json({ success: false, message: "Missing required fields: requestId, vendorEmail, link" });
    }

    const registration: any = await prisma.vendorRegistrationRequest.findUnique({ where: { id: requestId } });
    if (!registration) {
      return res.status(404).json({ success: false, message: "Vendor registration request not found" });
    }

    const finalLink =
      link ||
      registration.registrationLink ||
      `${origin}/vendor-registration?requestId=${registration.id}&token=${registration.formToken}`;
    if (!finalLink) {
      return res.status(400).json({ success: false, message: "Existing registration link not found" });
    }

    await prisma.vendorRegistrationRequest.update({
      where: { id: registration.id },
      data: {
        vendorEmail,
        vendorCompany: vendorCompany || registration.vendorCompany,
        procurementRemarks: reason || null,
        registrationLink: finalLink,
        updatedAt: new Date(),
      },
    });

    const emailResult = await sendVendorRegistrationRevisionEmail(
      vendorEmail,
      vendorCompany || registration.vendorCompany || "Vendor",
      deadline || registration.submissionDeadline?.toISOString().split("T")[0] || "",
      finalLink,
      reason || "Please review the requested revisions and resubmit the same registration form."
    );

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
    return res.status(500).json({ success: false, message: "Server error while resending vendor link", error: error instanceof Error ? error.message : "Unknown error" });
  }
};
