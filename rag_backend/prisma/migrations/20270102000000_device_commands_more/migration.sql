-- More changes the product can ask the attendance terminal for: privilege level, card number, block/unblock (product side),
-- delete (terminal only), set the terminal clock, plus automatic retries. Safe to run twice.
ALTER TABLE hr_device_commands DROP CONSTRAINT IF EXISTS hr_device_commands_kind_check;
ALTER TABLE hr_device_commands ADD CONSTRAINT hr_device_commands_kind_check
  CHECK (kind IN ('RENAME','ADD','SET_PRIVILEGE','SET_CARD','BLOCK','UNBLOCK','DELETE','SET_CLOCK'));
ALTER TABLE hr_device_commands ADD COLUMN IF NOT EXISTS value text;
ALTER TABLE hr_device_commands ADD COLUMN IF NOT EXISTS attempts integer NOT NULL DEFAULT 0;
ALTER TABLE hr_device_commands ADD COLUMN IF NOT EXISTS retry_at timestamptz;
