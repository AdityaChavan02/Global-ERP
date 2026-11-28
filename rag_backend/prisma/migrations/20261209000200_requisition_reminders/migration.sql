CREATE TABLE IF NOT EXISTS "hr_requisition_reminders" ("id" BIGSERIAL PRIMARY KEY, "requisition_id" TEXT NOT NULL, "sent_at" TIMESTAMP NOT NULL DEFAULT now());
