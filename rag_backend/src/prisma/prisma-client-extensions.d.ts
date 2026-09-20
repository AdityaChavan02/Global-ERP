import "@prisma/client";

declare module "@prisma/client" {
  interface PrismaClient {
    exportVendor: any;
    exportVendorSubmission: any;
  }
}
