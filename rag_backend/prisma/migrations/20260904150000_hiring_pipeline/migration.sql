-- Hiring pipeline: offer acceptance, employment agreement, CEO designation,
-- plus the feedback HR-review block and the public exit-interview token.
-- Additive, guarded, idempotent. Apply RLS_apply.sql after this.

-- Feedback "HR Use Only" block
ALTER TABLE "recruitment_form_submissions" ADD COLUMN IF NOT EXISTS "hr_review" JSONB;

-- Public exit-interview token on the ExitCase
ALTER TABLE "exit_cases" ADD COLUMN IF NOT EXISTS "interview_token" TEXT;
ALTER TABLE "exit_cases" ADD COLUMN IF NOT EXISTS "interview_token_expires_at" TIMESTAMP(3);
CREATE UNIQUE INDEX IF NOT EXISTS "exit_cases_interview_token_key" ON "exit_cases"("interview_token");

-- CEO designation
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "is_ceo" BOOLEAN NOT NULL DEFAULT false;

-- Offer-letter acceptance (typed-name e-signature)
ALTER TABLE "OfferLetter" ADD COLUMN IF NOT EXISTS "acceptance_token" TEXT;
ALTER TABLE "OfferLetter" ADD COLUMN IF NOT EXISTS "accepted_at" TIMESTAMP(3);
ALTER TABLE "OfferLetter" ADD COLUMN IF NOT EXISTS "acceptance_name" TEXT;
ALTER TABLE "OfferLetter" ADD COLUMN IF NOT EXISTS "acceptance_ip" TEXT;
ALTER TABLE "OfferLetter" ADD COLUMN IF NOT EXISTS "onboarding_id" TEXT;
ALTER TABLE "OfferLetter" ADD COLUMN IF NOT EXISTS "recruitment_candidate_id" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "OfferLetter_acceptance_token_key" ON "OfferLetter"("acceptance_token");

-- Employment agreement
CREATE TABLE IF NOT EXISTS "agreements" (
    "id" TEXT NOT NULL,
    "onboarding_id" TEXT NOT NULL,
    "candidate_name" TEXT NOT NULL,
    "candidate_email" TEXT NOT NULL,
    "department" TEXT,
    "designation" TEXT,
    "joining_date" TEXT,
    "employee_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'HrApproved',
    "company_data" JSONB,
    "hr_approved_by" TEXT,
    "hr_approved_at" TIMESTAMP(3),
    "ceo_signed_by" TEXT,
    "ceo_signature_name" TEXT,
    "ceo_signed_at" TIMESTAMP(3),
    "candidate_token" TEXT,
    "candidate_signature_name" TEXT,
    "candidate_signature_ip" TEXT,
    "candidate_signed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "agreements_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "agreements_candidate_token_key" ON "agreements"("candidate_token");
CREATE INDEX IF NOT EXISTS "agreements_status_idx" ON "agreements"("status");
CREATE INDEX IF NOT EXISTS "agreements_onboarding_id_idx" ON "agreements"("onboarding_id");
