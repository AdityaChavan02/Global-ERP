-- 6-digit PIN sign-in, usable only on a device that was set up for it; and the proof kept with a phone punch.
CREATE TABLE IF NOT EXISTS user_pins (
    user_id  integer PRIMARY KEY REFERENCES "User"(id) ON DELETE CASCADE,
    pin_hash text NOT NULL,
    failed   integer NOT NULL DEFAULT 0,
    set_at   timestamp(3) NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS user_pin_devices (
    token_hash   text PRIMARY KEY,
    user_id      integer NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    created_at   timestamp(3) NOT NULL DEFAULT now(),
    last_used_at timestamp(3)
);
CREATE INDEX IF NOT EXISTS user_pin_devices_user_idx ON user_pin_devices (user_id);
ALTER TABLE user_pins ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_pin_devices ENABLE ROW LEVEL SECURITY;
-- proof_enc: AES-256-GCM of where the punch was (coordinates, place names, the person's note, warning signs).
-- selfie_enc: AES-256-GCM of a small picture taken at the punch; removed after the retention period.
ALTER TABLE hr_phone_punch_log ADD COLUMN IF NOT EXISTS proof_enc text;
ALTER TABLE hr_phone_punch_log ADD COLUMN IF NOT EXISTS selfie_enc text;
