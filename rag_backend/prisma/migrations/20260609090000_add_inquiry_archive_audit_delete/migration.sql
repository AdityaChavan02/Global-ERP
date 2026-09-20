ALTER TYPE "InquiryFormType" ADD VALUE IF NOT EXISTS 'CUSTOMS_CLEARANCE';
ALTER TYPE "InquiryFormType" ADD VALUE IF NOT EXISTS 'TRANSPORT';

ALTER TABLE "export_inquiries"
  ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "deletedBy" TEXT,
  ADD COLUMN IF NOT EXISTS "deletionReason" TEXT;

CREATE TABLE IF NOT EXISTS "approved_inquiry_archives" (
  "id" TEXT NOT NULL,
  "inquiryId" TEXT NOT NULL,
  "submissionId" TEXT NOT NULL,
  "referenceNumber" TEXT NOT NULL,
  "formType" "InquiryFormType" NOT NULL,
  "vendorId" TEXT NOT NULL,
  "vendorEmail" TEXT NOT NULL,
  "inquirySnapshot" JSONB NOT NULL,
  "submissionSnapshot" JSONB NOT NULL,
  "approvalStatus" "InquiryStatus" NOT NULL,
  "revisionHistory" JSONB,
  "approvedAt" TIMESTAMP(3) NOT NULL,
  "approvedBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "approved_inquiry_archives_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "inquiry_audit_logs" (
  "id" TEXT NOT NULL,
  "inquiryId" TEXT NOT NULL,
  "submissionId" TEXT,
  "action" TEXT NOT NULL,
  "actor" TEXT NOT NULL,
  "remarks" TEXT,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "inquiry_audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "approved_inquiry_archives_submissionId_key" ON "approved_inquiry_archives"("submissionId");
CREATE INDEX IF NOT EXISTS "approved_inquiry_archives_referenceNumber_idx" ON "approved_inquiry_archives"("referenceNumber");
CREATE INDEX IF NOT EXISTS "approved_inquiry_archives_formType_idx" ON "approved_inquiry_archives"("formType");
CREATE INDEX IF NOT EXISTS "approved_inquiry_archives_vendorEmail_idx" ON "approved_inquiry_archives"("vendorEmail");
CREATE INDEX IF NOT EXISTS "approved_inquiry_archives_approvedAt_idx" ON "approved_inquiry_archives"("approvedAt");
CREATE INDEX IF NOT EXISTS "export_inquiries_deletedAt_idx" ON "export_inquiries"("deletedAt");
CREATE INDEX IF NOT EXISTS "inquiry_audit_logs_inquiryId_idx" ON "inquiry_audit_logs"("inquiryId");
CREATE INDEX IF NOT EXISTS "inquiry_audit_logs_submissionId_idx" ON "inquiry_audit_logs"("submissionId");
CREATE INDEX IF NOT EXISTS "inquiry_audit_logs_action_idx" ON "inquiry_audit_logs"("action");
CREATE INDEX IF NOT EXISTS "inquiry_audit_logs_createdAt_idx" ON "inquiry_audit_logs"("createdAt");

ALTER TABLE "approved_inquiry_archives"
  ADD CONSTRAINT "approved_inquiry_archives_inquiryId_fkey"
  FOREIGN KEY ("inquiryId") REFERENCES "export_inquiries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "approved_inquiry_archives"
  ADD CONSTRAINT "approved_inquiry_archives_submissionId_fkey"
  FOREIGN KEY ("submissionId") REFERENCES "inquiry_submissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "inquiry_audit_logs"
  ADD CONSTRAINT "inquiry_audit_logs_inquiryId_fkey"
  FOREIGN KEY ("inquiryId") REFERENCES "export_inquiries"("id") ON DELETE CASCADE ON UPDATE CASCADE;
