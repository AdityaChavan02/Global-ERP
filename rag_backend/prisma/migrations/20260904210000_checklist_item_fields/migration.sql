-- Checklist items become lightweight sub-tasks: assignee, due date, and
-- tracked time. All additive and guarded.

ALTER TABLE "task_checklist_items" ADD COLUMN IF NOT EXISTS "assignee_id" TEXT;
ALTER TABLE "task_checklist_items" ADD COLUMN IF NOT EXISTS "due_date" TEXT;
ALTER TABLE "task_checklist_items" ADD COLUMN IF NOT EXISTS "time_seconds" INTEGER NOT NULL DEFAULT 0;
