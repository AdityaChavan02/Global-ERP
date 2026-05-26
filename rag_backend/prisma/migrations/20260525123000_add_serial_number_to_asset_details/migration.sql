-- Add serial number fields to asset detail tables.
ALTER TABLE "ITAssetDetail"
ADD COLUMN IF NOT EXISTS "serialNumber" TEXT;

ALTER TABLE "GeneralAssetDetail"
ADD COLUMN IF NOT EXISTS "serialNumber" TEXT;

-- Backfill from the legacy modelName column where available.
UPDATE "ITAssetDetail"
SET "serialNumber" = COALESCE("serialNumber", "modelName")
WHERE "serialNumber" IS NULL;

UPDATE "GeneralAssetDetail"
SET "serialNumber" = COALESCE("serialNumber", "modelName")
WHERE "serialNumber" IS NULL;
