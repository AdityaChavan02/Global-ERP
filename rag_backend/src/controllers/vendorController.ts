import { Request, Response } from "express";
import { PrismaClient } from "@prisma/client";
import { syncVendorEscalationContacts } from "../services/vendorEscalationContacts";

const prisma = new PrismaClient();

export const createVendorRegistration = async (req: Request, res: Response) => {
  try {
    const { formData, requestId, formToken, vendorEmail, submissionDeadline } = req.body;

    console.log("📝 createVendorRegistration called with:", { requestId, vendorEmail, hasFormData: !!formData });

    let registration = null;
    if (requestId) {
      console.log(`🔍 Looking for existing registration with requestId: ${requestId}`);
      registration = await prisma.vendorRegistrationRequest.findUnique({ where: { id: requestId } });
      console.log(`${registration ? '✅ Found' : '❌ Not found'} existing registration`);
    }

    if (!registration) {
      if (!vendorEmail || !formToken) {
        return res.status(400).json({ success: false, message: "Missing vendorEmail or formToken" });
      }
      console.log(`📝 Creating new vendor registration for ${vendorEmail}`);
      registration = await prisma.vendorRegistrationRequest.create({
        data: {
          formToken,
          vendorEmail,
          status: "SUBMITTED",
          submissionDeadline: submissionDeadline ? new Date(submissionDeadline) : undefined,
        },
      });
      console.log(`✅ Created new registration with id: ${registration.id}`);
    } else {
      console.log(`📝 Updating existing registration ${registration.id} to SUBMITTED`);
      registration = await prisma.vendorRegistrationRequest.update({
        where: { id: registration.id },
        data: {
          vendorEmail: vendorEmail || registration.vendorEmail,
          formToken: formToken || registration.formToken,
          status: "SUBMITTED",
        },
      });
      console.log(`✅ Updated registration status to SUBMITTED`);
    }

    // Store the full form JSON in VendorRegistrationData linked to this request
    console.log(`📝 Upserting form data for registration ${registration.id}`);
    await prisma.vendorRegistrationData.upsert({
      where: { registrationRequestId: registration.id },
      create: {
        registrationRequestId: registration.id,
        formData: formData || {},
      },
      update: { formData: formData || {} },
    });
    await syncVendorEscalationContacts(prisma, registration.id, formData || {});
    console.log(`✅ Form data saved successfully`);

    console.log("✅ Vendor registration complete:", { requestId: registration.id, status: registration.status, vendorEmail });
    return res.status(201).json({ success: true, data: registration });
  } catch (error) {
    console.error("❌ Error creating vendor registration:", error);
    return res.status(500).json({ success: false, message: "Failed to create vendor registration", error: error instanceof Error ? error.message : "Unknown error" });
  }
};
