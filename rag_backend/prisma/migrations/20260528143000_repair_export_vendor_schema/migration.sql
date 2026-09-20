-- Repair the export vendor schema added by the first export modules migration.
-- The original migration created export_vendors without vendorId/submissionId
-- and did not create export_vendor_submissions.

ALTER TABLE "export_vendors"
ADD COLUMN IF NOT EXISTS "vendorId" TEXT;

UPDATE "export_vendors"
SET "vendorId" = CONCAT('EVND-', UPPER(SUBSTRING(REPLACE("id", '-', ''), 1, 12)))
WHERE "vendorId" IS NULL OR "vendorId" = '';

ALTER TABLE "export_vendors"
ALTER COLUMN "vendorId" SET NOT NULL;

ALTER TABLE "export_vendors"
ADD COLUMN IF NOT EXISTS "submissionId" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "export_vendors_vendorId_key" ON "export_vendors"("vendorId");

CREATE TABLE IF NOT EXISTS "export_vendor_submissions" (
    "id" TEXT NOT NULL,
    "vendorEmail" TEXT NOT NULL,
    "vendorName" TEXT NOT NULL,
    "companyName" TEXT,
    "contactPerson" TEXT,
    "phone" TEXT,
    "sourceInquiryId" TEXT,
    "companyProfile" JSONB,
    "bankDetails" JSONB,
    "serviceCapabilities" JSONB,
    "experience" JSONB,
    "financial" JSONB,
    "personnel" JSONB,
    "compliance" JSONB,
    "remarks" TEXT,
    "reviewedBy" TEXT,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "export_vendor_submissions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "export_vendor_submissions_vendorEmail_key"
ON "export_vendor_submissions"("vendorEmail");

INSERT INTO "export_vendor_submissions" (
    "id",
    "vendorEmail",
    "vendorName",
    "companyName",
    "contactPerson",
    "phone",
    "sourceInquiryId",
    "companyProfile",
    "bankDetails",
    "serviceCapabilities",
    "experience",
    "financial",
    "personnel",
    "compliance",
    "submittedAt",
    "createdAt",
    "updatedAt"
)
SELECT
    "id",
    "email",
    "vendorName",
    "companyName",
    "contactPerson",
    "phone",
    "sourceInquiryId",
    "registrationData"->'companyProfile',
    "registrationData"->'bankDetails',
    "registrationData"->'serviceCapabilities',
    "registrationData"->'experience',
    "registrationData"->'financial',
    "registrationData"->'personnel',
    "registrationData"->'compliance',
    "createdAt",
    "createdAt",
    CURRENT_TIMESTAMP
FROM "export_vendors"
WHERE "approvedAt" IS NULL
ON CONFLICT ("vendorEmail") DO NOTHING;
