-- Drop old mismatched table and all related inquiry tables, then recreate correctly

DROP TABLE IF EXISTS "inquiry_submissions" CASCADE;
DROP TABLE IF EXISTS "inquiry_vendor_assignments" CASCADE;
DROP TABLE IF EXISTS "export_inquiries" CASCADE;
DROP TABLE IF EXISTS "inquiry_reference_sequences" CASCADE;

-- Enums
DO $$ BEGIN
  CREATE TYPE "InquiryFormType" AS ENUM ('OCEAN_FREIGHT', 'AIR_FREIGHT', 'RAIL_FREIGHT', 'ROAD_FREIGHT');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "InquiryStatus" AS ENUM ('DRAFT', 'SENT', 'SUBMITTED', 'APPROVED', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

-- InquiryReferenceSequence
CREATE TABLE "inquiry_reference_sequences" (
    "id" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "sequence" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "inquiry_reference_sequences_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "inquiry_reference_sequences_year_key" ON "inquiry_reference_sequences"("year");

-- ExportInquiry
CREATE TABLE "export_inquiries" (
    "id" TEXT NOT NULL,
    "referenceNumber" TEXT NOT NULL,
    "formType" "InquiryFormType" NOT NULL DEFAULT 'OCEAN_FREIGHT',
    "status" "InquiryStatus" NOT NULL DEFAULT 'DRAFT',
    "sectionA" JSONB,
    "sectionB" JSONB,
    "sectionC" JSONB,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),
    CONSTRAINT "export_inquiries_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "export_inquiries_referenceNumber_key" ON "export_inquiries"("referenceNumber");
CREATE INDEX "export_inquiries_referenceNumber_idx" ON "export_inquiries"("referenceNumber");
CREATE INDEX "export_inquiries_formType_idx" ON "export_inquiries"("formType");
CREATE INDEX "export_inquiries_status_idx" ON "export_inquiries"("status");

-- InquiryVendorAssignment
CREATE TABLE "inquiry_vendor_assignments" (
    "id" TEXT NOT NULL,
    "inquiryId" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "vendorEmail" TEXT NOT NULL,
    "accessToken" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "inquiry_vendor_assignments_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "inquiry_vendor_assignments_accessToken_key" ON "inquiry_vendor_assignments"("accessToken");
CREATE UNIQUE INDEX "inquiry_vendor_assignments_inquiryId_vendorId_key" ON "inquiry_vendor_assignments"("inquiryId", "vendorId");
CREATE INDEX "inquiry_vendor_assignments_accessToken_idx" ON "inquiry_vendor_assignments"("accessToken");
CREATE INDEX "inquiry_vendor_assignments_vendorEmail_idx" ON "inquiry_vendor_assignments"("vendorEmail");

-- InquirySubmission
CREATE TABLE "inquiry_submissions" (
    "id" TEXT NOT NULL,
    "inquiryId" TEXT NOT NULL,
    "assignmentId" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "vendorEmail" TEXT NOT NULL,
    "status" "InquiryStatus" NOT NULL DEFAULT 'DRAFT',
    "sectionD" JSONB,
    "sectionE" JSONB,
    "sectionF" JSONB,
    "sectionG" JSONB,
    "sectionH" JSONB,
    "submittedAt" TIMESTAMP(3),
    "approvedAt" TIMESTAMP(3),
    "rejectedAt" TIMESTAMP(3),
    "reviewedBy" TEXT,
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "inquiry_submissions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "inquiry_submissions_assignmentId_key" ON "inquiry_submissions"("assignmentId");
CREATE INDEX "inquiry_submissions_inquiryId_idx" ON "inquiry_submissions"("inquiryId");
CREATE INDEX "inquiry_submissions_vendorEmail_idx" ON "inquiry_submissions"("vendorEmail");
CREATE INDEX "inquiry_submissions_status_idx" ON "inquiry_submissions"("status");

-- Foreign Keys
ALTER TABLE "inquiry_vendor_assignments"
    ADD CONSTRAINT "inquiry_vendor_assignments_inquiryId_fkey"
    FOREIGN KEY ("inquiryId") REFERENCES "export_inquiries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "inquiry_submissions"
    ADD CONSTRAINT "inquiry_submissions_inquiryId_fkey"
    FOREIGN KEY ("inquiryId") REFERENCES "export_inquiries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "inquiry_submissions"
    ADD CONSTRAINT "inquiry_submissions_assignmentId_fkey"
    FOREIGN KEY ("assignmentId") REFERENCES "inquiry_vendor_assignments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Add vendorId to export_vendors if missing
ALTER TABLE "export_vendors" ADD COLUMN IF NOT EXISTS "vendorId" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "export_vendors_vendorId_key" ON "export_vendors"("vendorId");
