-- Add serial number fields to asset detail tables.
-- Add serial number fields to possible asset detail tables (be tolerant of table name changes)
ALTER TABLE IF EXISTS "ITAssetDetail"
ADD COLUMN IF NOT EXISTS "serialNumber" TEXT;

ALTER TABLE IF EXISTS "AssetDetail"
ADD COLUMN IF NOT EXISTS "serialNumber" TEXT;

ALTER TABLE IF EXISTS "GeneralAssetDetail"
ADD COLUMN IF NOT EXISTS "serialNumber" TEXT;

ALTER TABLE IF EXISTS "VendorAssetDetail"
ADD COLUMN IF NOT EXISTS "serialNumber" TEXT;

-- Backfill from the legacy modelName column where available (only if table exists)
DO $$
BEGIN
	IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'ITAssetDetail') AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ITAssetDetail' AND column_name = 'modelName') THEN
		EXECUTE 'UPDATE "ITAssetDetail" SET "serialNumber" = COALESCE("serialNumber", "modelName") WHERE "serialNumber" IS NULL';
	END IF;
	IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'AssetDetail') AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'AssetDetail' AND column_name = 'modelName') THEN
		EXECUTE 'UPDATE "AssetDetail" SET "serialNumber" = COALESCE("serialNumber", "modelName") WHERE "serialNumber" IS NULL';
	END IF;
	IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'GeneralAssetDetail') AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'GeneralAssetDetail' AND column_name = 'modelName') THEN
		EXECUTE 'UPDATE "GeneralAssetDetail" SET "serialNumber" = COALESCE("serialNumber", "modelName") WHERE "serialNumber" IS NULL';
	END IF;
	IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'VendorAssetDetail') AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'VendorAssetDetail' AND column_name = 'modelName') THEN
		EXECUTE 'UPDATE "VendorAssetDetail" SET "serialNumber" = COALESCE("serialNumber", "modelName") WHERE "serialNumber" IS NULL';
	END IF;
END$$;
