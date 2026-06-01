import "@prisma/client";

declare module "@prisma/client" {
  interface PrismaClient {
    exportVendor: any;
    exportInquirySubmission: any;
    exportVendorSubmission: any;
    exportInquiryPackage: any;
    exportInquiryPackageRecipient: any;
  }
}
