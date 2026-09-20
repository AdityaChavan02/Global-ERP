-- Adds Task.task_type (nullable, no default). Additive and idempotent.
-- Populated on create/edit by determineTaskType() in the tasks route; the
-- column being null just means "not yet classified".

ALTER TABLE "tasks" ADD COLUMN IF NOT EXISTS "task_type" TEXT;
