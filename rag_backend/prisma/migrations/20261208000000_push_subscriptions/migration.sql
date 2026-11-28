CREATE TABLE IF NOT EXISTS "hr_push_subscriptions" (
  "endpoint" TEXT PRIMARY KEY,
  "employee_id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL DEFAULT 'default-org',
  "created_at" TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "hr_push_subscriptions_employee_idx" ON "hr_push_subscriptions" ("employee_id");
