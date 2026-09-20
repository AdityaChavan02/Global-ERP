ALTER TABLE "export_inquiries"
DROP COLUMN IF EXISTS "status";

ALTER TABLE "export_vendor_submissions"
DROP COLUMN IF EXISTS "status";

ALTER TABLE "export_vendors"
DROP COLUMN IF EXISTS "status";

ALTER TABLE "export_inquiry_packages"
DROP COLUMN IF EXISTS "status";

ALTER TABLE "export_inquiry_package_recipients"
DROP COLUMN IF EXISTS "status";
