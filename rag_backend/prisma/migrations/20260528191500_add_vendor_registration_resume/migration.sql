-- Add persisted resume-flow fields to vendor_registration_requests
ALTER TABLE "vendor_registration_requests"
ADD COLUMN IF NOT EXISTS "vendor_company" TEXT,
ADD COLUMN IF NOT EXISTS "registration_link" TEXT,
ADD COLUMN IF NOT EXISTS "procurement_remarks" TEXT;
