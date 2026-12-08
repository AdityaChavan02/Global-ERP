-- Changes to the people on the attendance terminal, asked for in the product and carried out by the office agent.
-- Only RENAME and ADD exist: nothing is ever deleted, and no fingerprint or face data is involved. Safe to run twice.
CREATE TABLE IF NOT EXISTS hr_device_commands (
  id            text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  device_serial text NOT NULL,
  kind          text NOT NULL CHECK (kind IN ('RENAME','ADD')),
  user_code     text NOT NULL,
  name          text NOT NULL,
  status        text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','DONE','FAILED')),
  error         text,
  requested_by  text NOT NULL,
  requested_at  timestamptz NOT NULL DEFAULT now(),
  finished_at   timestamptz
);
CREATE INDEX IF NOT EXISTS hr_device_commands_pending ON hr_device_commands (device_serial, status, requested_at);
ALTER TABLE hr_device_commands ENABLE ROW LEVEL SECURITY;
