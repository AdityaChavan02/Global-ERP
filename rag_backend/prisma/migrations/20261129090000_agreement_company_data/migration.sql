-- The agreements table was created without this column on databases made from an earlier version of the pipeline.
ALTER TABLE "agreements" ADD COLUMN IF NOT EXISTS "company_data" JSONB;
