-- Management task board (decisions and reviews, with a notes thread and reminders) and gratuity payments. Safe to run twice.
CREATE TABLE IF NOT EXISTS hr_mgmt_task_types (
  name text PRIMARY KEY,
  color text NOT NULL,
  created_at timestamp(3) NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS hr_mgmt_tasks (
  id text PRIMARY KEY,
  title text NOT NULL,
  description text,
  type text NOT NULL DEFAULT 'Decision',
  priority text NOT NULL DEFAULT 'MEDIUM',
  status text NOT NULL DEFAULT 'OPEN',
  due_at timestamp(3),
  pending_with text[] NOT NULL DEFAULT '{}',
  created_by text NOT NULL,
  remind_at timestamp(3),
  remind_every text NOT NULL DEFAULT 'NONE',
  created_at timestamp(3) NOT NULL DEFAULT now(),
  updated_at timestamp(3) NOT NULL DEFAULT now(),
  closed_at timestamp(3)
);
CREATE INDEX IF NOT EXISTS hr_mgmt_tasks_due_idx ON hr_mgmt_tasks (status, due_at);
CREATE TABLE IF NOT EXISTS hr_mgmt_task_notes (
  id text PRIMARY KEY,
  task_id text NOT NULL REFERENCES hr_mgmt_tasks(id) ON DELETE CASCADE,
  author text NOT NULL,
  body text NOT NULL,
  created_at timestamp(3) NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hr_mgmt_task_notes_task_idx ON hr_mgmt_task_notes (task_id, created_at);
CREATE TABLE IF NOT EXISTS hr_gratuity_payments (
  id text PRIMARY KEY,
  employee_id text NOT NULL,
  amount double precision NOT NULL,
  paid_on timestamp(3) NOT NULL DEFAULT now(),
  note text,
  created_by text,
  created_at timestamp(3) NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hr_gratuity_payments_emp_idx ON hr_gratuity_payments (employee_id);
ALTER TABLE hr_mgmt_task_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE hr_mgmt_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE hr_mgmt_task_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE hr_gratuity_payments ENABLE ROW LEVEL SECURITY;
