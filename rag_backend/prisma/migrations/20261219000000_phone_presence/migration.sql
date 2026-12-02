-- Where an outside phone punch ends: the moment the person moved away from the place, or location was lost.
-- No position trail is kept: one row per event, with the distance only. Safe to run twice.
CREATE TABLE IF NOT EXISTS hr_phone_presence (
  id          text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  employee_id text NOT NULL,
  at          timestamptz NOT NULL DEFAULT now(),
  kind        text NOT NULL CHECK (kind IN ('LEFT','LOST')),
  distance_m  integer,
  accuracy_m  integer
);
CREATE INDEX IF NOT EXISTS hr_phone_presence_emp_at ON hr_phone_presence (employee_id, at);
ALTER TABLE hr_phone_presence ENABLE ROW LEVEL SECURITY;
