-- F8: IT asset self-reported health. Additive only - a new enum type and
-- five new nullable/defaulted columns, guarded to be safe to retry.
DO $$ BEGIN
  CREATE TYPE "AssetHealthStatus" AS ENUM ('WORKING_FINE', 'NEEDS_SERVICE', 'NEEDS_REPLACEMENT', 'DAMAGED', 'LOST');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "ITAssetDetail" ADD COLUMN IF NOT EXISTS "health_status" "AssetHealthStatus" NOT NULL DEFAULT 'WORKING_FINE';
ALTER TABLE "ITAssetDetail" ADD COLUMN IF NOT EXISTS "health_reason" TEXT;
ALTER TABLE "ITAssetDetail" ADD COLUMN IF NOT EXISTS "health_note" TEXT;
ALTER TABLE "ITAssetDetail" ADD COLUMN IF NOT EXISTS "photo_url" TEXT;
ALTER TABLE "ITAssetDetail" ADD COLUMN IF NOT EXISTS "serial_plate_url" TEXT;
