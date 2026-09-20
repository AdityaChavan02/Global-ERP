-- IT Asset (Laptop & Mobile) Issuance form stored as JSON on the existing
-- AssetAssignment row. Additive, guarded, idempotent. No RLS change - the
-- AssetAssignment policies already cover the new column.

ALTER TABLE "AssetAssignment" ADD COLUMN IF NOT EXISTS "issuance_form" JSONB;
