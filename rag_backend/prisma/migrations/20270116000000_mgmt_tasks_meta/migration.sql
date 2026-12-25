-- Management tasks: who last changed a task. Safe to run twice.
ALTER TABLE hr_mgmt_tasks ADD COLUMN IF NOT EXISTS updated_by text;
ALTER TABLE hr_mgmt_tasks ADD COLUMN IF NOT EXISTS closed_by text;
