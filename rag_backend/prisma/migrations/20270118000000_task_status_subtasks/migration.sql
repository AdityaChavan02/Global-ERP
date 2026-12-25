-- Tasks: five statuses (To do, Doing, On hold, At risk, Done) and subtasks. Safe to run twice.
ALTER TABLE hr_mgmt_tasks ADD COLUMN IF NOT EXISTS parent_id text;
ALTER TABLE hr_mgmt_tasks ALTER COLUMN status SET DEFAULT 'TODO';
UPDATE hr_mgmt_tasks SET status = 'TODO' WHERE status = 'OPEN';
UPDATE hr_mgmt_tasks SET status = 'DOING' WHERE status = 'IN_PROGRESS';
CREATE INDEX IF NOT EXISTS hr_mgmt_tasks_parent_idx ON hr_mgmt_tasks (parent_id);
