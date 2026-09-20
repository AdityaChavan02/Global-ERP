-- F11: policy effective date + typed signature name on acknowledgment.
-- Additive only - two new nullable columns, guarded to be safe to retry.
ALTER TABLE "hr_policy_documents" ADD COLUMN IF NOT EXISTS "effective_date" TIMESTAMP(3);
ALTER TABLE "hr_policy_acknowledgments" ADD COLUMN IF NOT EXISTS "signature_name" TEXT;
