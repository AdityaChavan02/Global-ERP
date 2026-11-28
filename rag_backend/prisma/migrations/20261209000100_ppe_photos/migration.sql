CREATE TABLE IF NOT EXISTS "hr_ppe_photos" ("log_id" TEXT PRIMARY KEY, "data" BYTEA NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now());
