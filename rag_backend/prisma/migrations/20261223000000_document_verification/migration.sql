-- A person checks an uploaded document and marks it verified or rejected.
ALTER TABLE hr_employee_documents ADD COLUMN IF NOT EXISTS verification TEXT;
ALTER TABLE hr_employee_documents ADD COLUMN IF NOT EXISTS verified_by TEXT;
ALTER TABLE hr_employee_documents ADD COLUMN IF NOT EXISTS verified_at TIMESTAMP(3);
ALTER TABLE hr_employee_documents ADD COLUMN IF NOT EXISTS verify_note TEXT;
