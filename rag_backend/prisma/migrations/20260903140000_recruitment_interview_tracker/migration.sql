-- Recruitment / Interview Tracker. Additive and guarded: CREATE TABLE IF NOT
-- EXISTS, every column nullable or defaulted, FKs added inside a DO guard.
-- Safe to run more than once. Apply RLS_apply.sql after this.

CREATE TABLE IF NOT EXISTS "recruitment_candidates" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "positionTitle" TEXT NOT NULL,
    "department" TEXT,
    "source" TEXT,
    "stage" TEXT NOT NULL DEFAULT 'Applied',
    "expectedCtc" TEXT,
    "offeredCtc" TEXT,
    "notes" TEXT,
    "createdBy" TEXT NOT NULL,
    "onboardingCandidateId" TEXT,
    "employeeId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "recruitment_candidates_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "interview_rounds" (
    "id" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "roundNumber" INTEGER NOT NULL,
    "kind" TEXT,
    "interviewerEmpno" TEXT,
    "interviewerName" TEXT,
    "interviewerEmail" TEXT,
    "scheduledAt" TIMESTAMP(3),
    "mode" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Locked',
    "outcome" TEXT,
    "feedbackSubmissionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "interview_rounds_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "recruitment_form_submissions" (
    "id" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "formType" TEXT NOT NULL,
    "roundId" TEXT,
    "token" TEXT NOT NULL,
    "recipientEmail" TEXT NOT NULL,
    "recipientName" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Sent',
    "formData" JSONB,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submittedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    CONSTRAINT "recruitment_form_submissions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "recruitment_candidates_stage_idx" ON "recruitment_candidates"("stage");
CREATE INDEX IF NOT EXISTS "recruitment_candidates_email_idx" ON "recruitment_candidates"("email");
CREATE UNIQUE INDEX IF NOT EXISTS "interview_rounds_candidateId_roundNumber_key" ON "interview_rounds"("candidateId", "roundNumber");
CREATE UNIQUE INDEX IF NOT EXISTS "recruitment_form_submissions_token_key" ON "recruitment_form_submissions"("token");
CREATE INDEX IF NOT EXISTS "recruitment_form_submissions_candidateId_idx" ON "recruitment_form_submissions"("candidateId");
CREATE INDEX IF NOT EXISTS "recruitment_form_submissions_token_idx" ON "recruitment_form_submissions"("token");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'interview_rounds_candidateId_fkey') THEN
    ALTER TABLE "interview_rounds"
      ADD CONSTRAINT "interview_rounds_candidateId_fkey"
      FOREIGN KEY ("candidateId") REFERENCES "recruitment_candidates"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'recruitment_form_submissions_candidateId_fkey') THEN
    ALTER TABLE "recruitment_form_submissions"
      ADD CONSTRAINT "recruitment_form_submissions_candidateId_fkey"
      FOREIGN KEY ("candidateId") REFERENCES "recruitment_candidates"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
