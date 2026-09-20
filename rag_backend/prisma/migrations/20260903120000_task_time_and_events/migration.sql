-- Task time tracking + calendar events. Additive; guarded.

CREATE TABLE IF NOT EXISTS "task_time_entries" (
    "id" TEXT NOT NULL,
    "task_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "started_at" TIMESTAMP(3) NOT NULL,
    "ended_at" TIMESTAMP(3),
    "duration_seconds" INTEGER,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "task_time_entries_pkey" PRIMARY KEY ("id")
);
CREATE TABLE IF NOT EXISTS "calendar_events" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "date" TEXT NOT NULL,
    "start_time" TEXT,
    "end_time" TEXT,
    "all_day" BOOLEAN NOT NULL DEFAULT true,
    "location" TEXT,
    "project_id" TEXT,
    "created_by" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "calendar_events_pkey" PRIMARY KEY ("id")
);
CREATE TABLE IF NOT EXISTS "calendar_event_attendees" (
    "event_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    CONSTRAINT "calendar_event_attendees_pkey" PRIMARY KEY ("event_id","employee_id")
);
CREATE INDEX IF NOT EXISTS "task_time_entries_task_id_idx" ON "task_time_entries"("task_id");
CREATE INDEX IF NOT EXISTS "task_time_entries_employee_id_ended_at_idx" ON "task_time_entries"("employee_id","ended_at");
CREATE INDEX IF NOT EXISTS "calendar_events_date_idx" ON "calendar_events"("date");
CREATE INDEX IF NOT EXISTS "calendar_events_created_by_idx" ON "calendar_events"("created_by");
CREATE INDEX IF NOT EXISTS "calendar_event_attendees_employee_id_idx" ON "calendar_event_attendees"("employee_id");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name='task_time_entries_task_id_fkey') THEN
    ALTER TABLE "task_time_entries" ADD CONSTRAINT "task_time_entries_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name='calendar_events_project_id_fkey') THEN
    ALTER TABLE "calendar_events" ADD CONSTRAINT "calendar_events_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "pmg_projects"("projectId") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name='calendar_event_attendees_event_id_fkey') THEN
    ALTER TABLE "calendar_event_attendees" ADD CONSTRAINT "calendar_event_attendees_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "calendar_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
