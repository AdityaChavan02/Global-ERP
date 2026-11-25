-- Kind of hiring: INTERN (fixed-duration contract), JUNIOR (probation, then permanent), MANAGER, or other permanent roles.
ALTER TABLE "recruitment_roles" ADD COLUMN IF NOT EXISTS "hiring_type" TEXT;
ALTER TABLE "recruitment_roles" ADD COLUMN IF NOT EXISTS "contract_months" INTEGER;
ALTER TABLE "recruitment_roles" ADD COLUMN IF NOT EXISTS "probation_months" INTEGER;
ALTER TABLE "recruitment_candidates" ADD COLUMN IF NOT EXISTS "hiring_type" TEXT;
ALTER TABLE "recruitment_candidates" ADD COLUMN IF NOT EXISTS "contract_months" INTEGER;
ALTER TABLE "recruitment_candidates" ADD COLUMN IF NOT EXISTS "probation_months" INTEGER;
