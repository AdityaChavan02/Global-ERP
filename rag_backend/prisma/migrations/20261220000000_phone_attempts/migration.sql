-- Every try at a phone punch is written down: that it started, and where and why it failed (including failures on the
-- phone that never reach the server). HR can then tell "the system threw an error" from "the person never tried". Safe to run twice.
CREATE TABLE IF NOT EXISTS hr_phone_attempts (
  id          text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  employee_id text NOT NULL,
  at          timestamptz NOT NULL DEFAULT now(),
  stage       text NOT NULL CHECK (stage IN ('START','FAIL')),
  step        text,
  message     text,
  device      text
);
CREATE INDEX IF NOT EXISTS hr_phone_attempts_emp_at ON hr_phone_attempts (employee_id, at);
ALTER TABLE hr_phone_attempts ENABLE ROW LEVEL SECURITY;
