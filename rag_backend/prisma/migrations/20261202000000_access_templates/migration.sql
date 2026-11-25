-- Configurable access: a template of module grants per role and per department.
CREATE TABLE IF NOT EXISTS "hr_access_templates" (
  "id" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "grants" JSONB NOT NULL DEFAULT '{}',
  "updated_by" TEXT,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "organization_id" TEXT NOT NULL DEFAULT 'default-org',
  CONSTRAINT "hr_access_templates_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "hr_access_templates_org_kind_key" ON "hr_access_templates"("organization_id", "kind", "key");
