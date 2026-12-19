-- The policy document(s) HR attaches for an employee (policy copy, e-card). The employee sees them in their own profile. Safe to run twice.
CREATE TABLE IF NOT EXISTS "hr_medical_policy_documents" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "employee_id" TEXT NOT NULL,
  "filename" TEXT NOT NULL,
  "storage_path" TEXT NOT NULL,
  "download_url" TEXT NOT NULL,
  "size" INTEGER NOT NULL DEFAULT 0,
  "mime_type" TEXT,
  "uploaded_by" TEXT,
  "organization_id" TEXT NOT NULL DEFAULT 'default-org',
  "created_at" TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "hr_medical_policy_documents_emp" ON "hr_medical_policy_documents" ("employee_id");
ALTER TABLE "hr_medical_policy_documents" ENABLE ROW LEVEL SECURITY;
