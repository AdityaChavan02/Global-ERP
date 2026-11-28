CREATE TABLE IF NOT EXISTS "hr_medical_policies" (
  "employee_id" TEXT PRIMARY KEY,
  "policy_number" TEXT,
  "insurer" TEXT,
  "valid_till" TEXT,
  "organization_id" TEXT NOT NULL DEFAULT 'default-org',
  "updated_at" TIMESTAMP NOT NULL DEFAULT now()
);
