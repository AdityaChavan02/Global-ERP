CREATE TABLE IF NOT EXISTS "hr_forms" (
  "id" TEXT PRIMARY KEY,
  "kind" TEXT NOT NULL,
  "subject_id" TEXT,
  "title" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'IN_PROGRESS',
  "stage" INTEGER NOT NULL DEFAULT 0,
  "data" JSONB NOT NULL DEFAULT '{}',
  "history" JSONB NOT NULL DEFAULT '[]',
  "created_by" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "organization_id" TEXT NOT NULL DEFAULT 'default-org'
);
CREATE INDEX IF NOT EXISTS "hr_forms_organization_id_kind_idx" ON "hr_forms" ("organization_id", "kind");
CREATE INDEX IF NOT EXISTS "hr_forms_subject_id_idx" ON "hr_forms" ("subject_id");
ALTER TABLE "hr_forms" ENABLE ROW LEVEL SECURITY;
