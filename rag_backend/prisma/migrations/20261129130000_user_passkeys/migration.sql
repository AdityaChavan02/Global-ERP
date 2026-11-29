-- Passkeys: the second sign-in step with the phone's or computer's own fingerprint, face or PIN. Only the public half of
-- each key is stored; the private half never leaves the person's device.
CREATE TABLE IF NOT EXISTS user_passkeys (
    id           text PRIMARY KEY,
    user_id      integer NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
    public_key   bytea NOT NULL,
    counter      bigint NOT NULL DEFAULT 0,
    transports   text[] NOT NULL DEFAULT '{}',
    created_at   timestamp(3) NOT NULL DEFAULT now(),
    last_used_at timestamp(3)
);
CREATE INDEX IF NOT EXISTS user_passkeys_user_idx ON user_passkeys (user_id);
ALTER TABLE user_passkeys ENABLE ROW LEVEL SECURITY;
