-- HR can set how many interview rounds a candidate has, leave remarks on a round, and keep dated notes on a candidate.
ALTER TABLE "interview_rounds" ADD COLUMN IF NOT EXISTS "remarks" TEXT;
CREATE TABLE IF NOT EXISTS "recruitment_candidate_notes" (
  "id" TEXT NOT NULL,
  "candidate_id" TEXT NOT NULL,
  "note" TEXT NOT NULL,
  "author_empno" TEXT,
  "author_name" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "organization_id" TEXT NOT NULL DEFAULT 'default-org',
  CONSTRAINT "recruitment_candidate_notes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "recruitment_candidate_notes_candidate_fkey" FOREIGN KEY ("candidate_id") REFERENCES "recruitment_candidates"("id") ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS "recruitment_candidate_notes_candidate_idx" ON "recruitment_candidate_notes"("candidate_id");
