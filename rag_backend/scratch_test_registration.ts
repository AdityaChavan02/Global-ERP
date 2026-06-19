import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

async function main() {
  console.log("=== Cleaning up any old test submissions ===");
  await prisma.exportVendorSubmission.deleteMany({
    where: {
      vendorEmail: { in: ["vendor1@test.com", "vendor2@test.com", "vendor3@test.com"] }
    }
  });

  const vendors = [
    { email: "vendor1@test.com", name: "Vendor One" },
    { email: "vendor2@test.com", name: "Vendor Two" },
    { email: "vendor3@test.com", name: "Vendor Three" }
  ];

  console.log("Inserting 3 submissions...");
  for (const v of vendors) {
    const payload = {
      companyProfile: {
        legalName: v.name,
        tradeName: v.name + " Corp",
        email: v.email,
        mobile: "1234567890",
        contactPerson: "Contact " + v.name,
      },
      bankDetails: {},
      serviceCapabilities: {
        logisticsModes: ["Air"],
      },
      experience: [],
      financial: [],
      personnel: [],
      compliance: {},
      sourceInquiryId: null
    };

    const email = payload.companyProfile.email;
    const vendorName = payload.companyProfile.legalName;

    await prisma.exportVendorSubmission.create({
      data: {
        vendorEmail: email,
        vendorName,
        companyName: payload.companyProfile.tradeName,
        contactPerson: payload.companyProfile.contactPerson,
        phone: payload.companyProfile.mobile,
        companyProfile: payload.companyProfile,
        bankDetails: payload.bankDetails,
        serviceCapabilities: payload.serviceCapabilities,
        experience: payload.experience,
        financial: payload.financial,
        personnel: payload.personnel,
        compliance: payload.compliance,
        sourceInquiryId: payload.sourceInquiryId
      }
    });
    console.log("Created:", v.email);
  }

  console.log("\nChecking pending submissions in DB:");
  const pending = await prisma.exportVendorSubmission.findMany({
    where: { reviewedAt: null }
  });
  console.log("Pending Submissions count:", pending.length);
  pending.forEach(p => console.log(`- ${p.vendorEmail}: ${p.vendorName}`));

  // Clean up
  await prisma.exportVendorSubmission.deleteMany({
    where: {
      vendorEmail: { in: ["vendor1@test.com", "vendor2@test.com", "vendor3@test.com"] }
    }
  });
  console.log("\nCleanup done.");
}

main().catch(console.error).finally(() => prisma.$disconnect());
