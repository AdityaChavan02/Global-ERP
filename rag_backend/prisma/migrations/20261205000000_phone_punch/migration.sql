-- Phone punch: work sites, per-person profile (consent + encrypted face template), and a log of every attempt.
CREATE TABLE IF NOT EXISTS hr_phone_sites (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  radius_m INTEGER NOT NULL DEFAULT 150,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  organization_id TEXT NOT NULL DEFAULT 'default-org',
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS hr_phone_profiles (
  employee_id TEXT PRIMARY KEY,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  method TEXT NOT NULL DEFAULT 'FACE',          -- FACE | LOCATION_ONLY (the non-camera alternative, same pay effect)
  site_ids TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  consent_version TEXT,
  consent_at TIMESTAMP,
  refused_at TIMESTAMP,                         -- refusal is recorded and carries no penalty
  template_enc TEXT,                            -- AES-256-GCM of the face template; never an image
  enrolled_at TIMESTAMP,
  organization_id TEXT NOT NULL DEFAULT 'default-org',
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS hr_phone_punch_log (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL,
  at TIMESTAMP NOT NULL DEFAULT NOW(),
  result TEXT NOT NULL,                         -- RECORDED | FLAGGED | REJECTED | APPROVED
  reason TEXT,
  site_id TEXT,
  distance_m DOUBLE PRECISION,
  accuracy_m DOUBLE PRECISION,
  face_distance DOUBLE PRECISION,
  method TEXT,
  ip TEXT,
  decided_by TEXT,
  decided_at TIMESTAMP,
  organization_id TEXT NOT NULL DEFAULT 'default-org'
);
CREATE INDEX IF NOT EXISTS hr_phone_punch_log_emp ON hr_phone_punch_log (employee_id, at DESC);
CREATE INDEX IF NOT EXISTS hr_phone_punch_log_result ON hr_phone_punch_log (result, at DESC);
