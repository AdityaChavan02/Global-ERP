CREATE TABLE IF NOT EXISTS "hr_policy_change_log" (
  "id" TEXT NOT NULL,
  "batch_id" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "label" TEXT,
  "previous_value" JSONB,
  "new_value" JSONB,
  "changed_by_name" TEXT,
  "changed_by_empno" TEXT,
  "changed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "organization_id" TEXT NOT NULL DEFAULT 'default-org',
  CONSTRAINT "hr_policy_change_log_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "hr_policy_change_log_changed_at_idx" ON "hr_policy_change_log"("changed_at");
CREATE INDEX IF NOT EXISTS "hr_policy_change_log_batch_id_idx" ON "hr_policy_change_log"("batch_id");
