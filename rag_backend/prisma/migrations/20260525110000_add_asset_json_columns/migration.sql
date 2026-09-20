-- Add JSON asset payloads to the two remaining asset tables.
ALTER TABLE "AssetAssignment"
ADD COLUMN IF NOT EXISTS "assets" JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE "VendorAssetRecord"
ADD COLUMN IF NOT EXISTS "assets" JSONB NOT NULL DEFAULT '[]'::jsonb;