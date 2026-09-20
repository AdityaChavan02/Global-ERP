-- Automatic task creation: dedup key + grouping kind on tasks.
ALTER TABLE "tasks" ADD COLUMN IF NOT EXISTS "auto_source" TEXT;
ALTER TABLE "tasks" ADD COLUMN IF NOT EXISTS "auto_kind" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "tasks_auto_source_key" ON "tasks"("auto_source");
