CREATE TABLE IF NOT EXISTS "recruitment_role_titles" (
  "id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "title_key" TEXT NOT NULL,
  "created_by" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "organization_id" TEXT NOT NULL DEFAULT 'default-org',
  CONSTRAINT "recruitment_role_titles_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "recruitment_role_titles_organization_id_title_key_key" ON "recruitment_role_titles"("organization_id","title_key");
