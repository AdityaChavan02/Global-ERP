ALTER TABLE "export_vendors"
ADD COLUMN IF NOT EXISTS "logisticsModes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

UPDATE "export_vendors"
SET "logisticsModes" = ARRAY(
  SELECT jsonb_array_elements_text("registrationData"->'serviceCapabilities'->'logisticsModes')
)
WHERE "registrationData"->'serviceCapabilities'->'logisticsModes' IS NOT NULL
  AND COALESCE(array_length("logisticsModes", 1), 0) = 0;
