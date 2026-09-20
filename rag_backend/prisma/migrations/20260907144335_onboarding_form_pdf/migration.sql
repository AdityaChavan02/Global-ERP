-- F9: store the company-format PDF captured from each rendered onboarding
-- form. Additive only - one new nullable column per submission table,
-- guarded to be safe to retry.
ALTER TABLE "ESISubmission" ADD COLUMN IF NOT EXISTS "pdfUrl" TEXT;
ALTER TABLE "EPFSubmission" ADD COLUMN IF NOT EXISTS "pdfUrl" TEXT;
ALTER TABLE "NominationSubmission" ADD COLUMN IF NOT EXISTS "pdfUrl" TEXT;
