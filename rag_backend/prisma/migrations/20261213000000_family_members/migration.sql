-- People covered under an employee's medical policy: one row each, with their own documents. Safe to run twice.
CREATE TABLE IF NOT EXISTS "hr_family_members" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "employee_id" TEXT NOT NULL,
  "relation" TEXT NOT NULL,
  "first_name" TEXT NOT NULL,
  "last_name" TEXT NOT NULL DEFAULT '',
  "phone" TEXT,
  "dob" TEXT,
  "age" INTEGER CHECK ("age" BETWEEN 0 AND 120),
  "photo" TEXT,
  "organization_id" TEXT NOT NULL DEFAULT 'default-org',
  "created_at" TIMESTAMP NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "hr_family_members_emp" ON "hr_family_members" ("employee_id");
CREATE TABLE IF NOT EXISTS "hr_family_documents" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "member_id" TEXT NOT NULL REFERENCES "hr_family_members"("id") ON DELETE CASCADE,
  "employee_id" TEXT NOT NULL,
  "doc_type" TEXT NOT NULL,
  "filename" TEXT NOT NULL,
  "storage_path" TEXT NOT NULL,
  "download_url" TEXT NOT NULL,
  "size" INTEGER NOT NULL DEFAULT 0,
  "mime_type" TEXT,
  "created_at" TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "hr_family_documents_member" ON "hr_family_documents" ("member_id");
ALTER TABLE "hr_family_members" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "hr_family_documents" ENABLE ROW LEVEL SECURITY;
