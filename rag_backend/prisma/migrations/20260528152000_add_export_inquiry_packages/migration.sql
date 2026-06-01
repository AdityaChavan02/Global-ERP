ALTER TABLE "export_vendors"
ADD COLUMN IF NOT EXISTS "logisticsModes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

UPDATE "export_vendors"
SET "logisticsModes" = ARRAY(
  SELECT jsonb_array_elements_text("registrationData"->'serviceCapabilities'->'logisticsModes')
)
WHERE "registrationData"->'serviceCapabilities'->'logisticsModes' IS NOT NULL
  AND COALESCE(array_length("logisticsModes", 1), 0) = 0;

CREATE TABLE IF NOT EXISTS "export_inquiry_packages" (
    "id" TEXT NOT NULL,
    "packageId" TEXT NOT NULL,
    "selectedForms" JSONB NOT NULL,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "export_inquiry_packages_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "export_inquiry_packages_packageId_key"
ON "export_inquiry_packages"("packageId");

CREATE TABLE IF NOT EXISTS "export_inquiry_package_recipients" (
    "id" TEXT NOT NULL,
    "packageId" TEXT NOT NULL,
    "vendorId" TEXT,
    "vendorName" TEXT NOT NULL,
    "vendorEmail" TEXT NOT NULL,
    "link" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "export_inquiry_package_recipients_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "export_inquiry_package_recipients"
DROP CONSTRAINT IF EXISTS "export_inquiry_package_recipients_packageId_fkey";

ALTER TABLE "export_inquiry_package_recipients"
ADD CONSTRAINT "export_inquiry_package_recipients_packageId_fkey"
FOREIGN KEY ("packageId") REFERENCES "export_inquiry_packages"("packageId")
ON DELETE CASCADE ON UPDATE CASCADE;
