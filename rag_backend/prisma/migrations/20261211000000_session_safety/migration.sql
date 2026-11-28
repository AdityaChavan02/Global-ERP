-- Ending sessions after a password change, a guess limit on reset codes, and only fingerprints of long-lived tokens.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS sessions_valid_from TIMESTAMP(3);
ALTER TABLE account_access_events ADD COLUMN IF NOT EXISTS attempts INTEGER NOT NULL DEFAULT 0;
-- A raw token is 80 characters, its fingerprint 64: safe to run again, and nobody is signed out.
UPDATE "RefreshToken" SET token = encode(sha256(convert_to(token, 'UTF8')), 'hex') WHERE length(token) = 80;
