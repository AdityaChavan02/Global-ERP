import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

async function main() {
  console.log("=== Database Before Insert ===");
  let submissions = await prisma.exportVendorSubmission.findMany();
  let vendors = await prisma.exportVendor.findMany();
  console.log("Submissions count:", submissions.length);
  console.log("Vendors count:", vendors.length);

  console.log("\nAttempting to insert a 3rd vendor submission...");
  const newSub = await prisma.exportVendorSubmission.create({
    data: {
      vendorEmail: "test3@example.com",
      vendorName: "Vendor Three",
      companyName: "Company Three",
      contactPerson: "Person Three",
      phone: "3333333333",
      companyProfile: {},
      bankDetails: {},
      serviceCapabilities: {},
      experience: [],
      financial: [],
      personnel: [],
      compliance: {},
    }
  });
  console.log("Successfully inserted submission:", newSub.vendorEmail);

  console.log("\nAttempting to insert a 3rd master vendor...");
  const newVendor = await prisma.exportVendor.create({
    data: {
      vendorId: "EVND-TEST-3",
      vendorName: "Vendor Three",
      companyName: "Company Three",
      contactPerson: "Person Three",
      email: "test3@example.com",
      phone: "3333333333",
      logisticsModes: ["Air"],
      registrationData: {},
      approvedAt: new Date(),
    }
  });
  console.log("Successfully inserted master vendor:", newVendor.email);

  console.log("\n=== Database After Insert ===");
  submissions = await prisma.exportVendorSubmission.findMany();
  vendors = await prisma.exportVendor.findMany();
  console.log("Submissions count:", submissions.length);
  submissions.forEach(s => console.log(`- ${s.vendorEmail}: ${s.vendorName}`));
  console.log("Vendors count:", vendors.length);
  vendors.forEach(v => console.log(`- ${v.email}: ${v.vendorName}`));

  // Cleanup the test insertion so we don't leave junk
  await prisma.exportVendorSubmission.delete({ where: { vendorEmail: "test3@example.com" } });
  await prisma.exportVendor.delete({ where: { email: "test3@example.com" } });
  console.log("\nCleaned up test records.");
}

main().catch(console.error).finally(() => prisma.$disconnect());
