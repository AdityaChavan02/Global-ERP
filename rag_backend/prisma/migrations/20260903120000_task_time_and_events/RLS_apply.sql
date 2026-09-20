-- Task time tracking + calendar events -- RLS. Apply after migration.sql.
-- psql -1 -v ON_ERROR_STOP=1 -f this. Idempotent. SECURITY DEFINER helpers
-- avoid the events<->attendees recursion (same as tasks<->task_assignees).

-- Calendar events (same recursion concern as tasks: events <-> attendees).
CREATE OR REPLACE FUNCTION rls.cal_event_visible(p_id text)
  RETURNS boolean LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public AS
$$ SELECT EXISTS (
     SELECT 1 FROM public.calendar_events e WHERE e.id = p_id AND (
       e.created_by = rls.empno() OR rls.is_head() OR rls.is_pmg() OR rls.is_admin()
       OR EXISTS (SELECT 1 FROM public.calendar_event_attendees a WHERE a.event_id = e.id AND a.employee_id = rls.empno())
       OR (e.project_id IS NOT NULL AND rls.project_visible(e.project_id))
     )
   ) $$;

CREATE OR REPLACE FUNCTION rls.cal_event_manageable(p_id text)
  RETURNS boolean LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public AS
$$ SELECT EXISTS (
     SELECT 1 FROM public.calendar_events e WHERE e.id = p_id AND (
       e.created_by = rls.empno() OR rls.is_head() OR rls.is_pmg() OR rls.is_admin()
     )
   ) $$;
GRANT EXECUTE ON FUNCTION rls.cal_event_visible(text) TO erp_app;
GRANT EXECUTE ON FUNCTION rls.cal_event_manageable(text) TO erp_app;

-- task_time_entries  [PROJECT  //  time tracking; you own your own entries, the task's managers can see/remove all]
ALTER TABLE "task_time_entries" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "task_time_entries_select" ON "task_time_entries";
CREATE POLICY "task_time_entries_select" ON "task_time_entries" FOR SELECT USING (employee_id = rls.empno() OR rls.task_manageable(task_id));
DROP POLICY IF EXISTS "task_time_entries_insert" ON "task_time_entries";
CREATE POLICY "task_time_entries_insert" ON "task_time_entries" FOR INSERT WITH CHECK (employee_id = rls.empno() AND rls.task_visible(task_id));
DROP POLICY IF EXISTS "task_time_entries_update" ON "task_time_entries";
CREATE POLICY "task_time_entries_update" ON "task_time_entries" FOR UPDATE USING (employee_id = rls.empno()) WITH CHECK (employee_id = rls.empno());
DROP POLICY IF EXISTS "task_time_entries_delete" ON "task_time_entries";
CREATE POLICY "task_time_entries_delete" ON "task_time_entries" FOR DELETE USING (employee_id = rls.empno() OR rls.task_manageable(task_id));

-- calendar_events  [PROJECT  //  calendar events (meetings / reminders); creator + heads manage, attendees + project-viewers see]
ALTER TABLE "calendar_events" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "calendar_events_select" ON "calendar_events";
CREATE POLICY "calendar_events_select" ON "calendar_events" FOR SELECT USING (rls.cal_event_visible(id));
DROP POLICY IF EXISTS "calendar_events_insert" ON "calendar_events";
CREATE POLICY "calendar_events_insert" ON "calendar_events" FOR INSERT WITH CHECK (created_by = rls.empno() AND NOT rls.is_hr());
DROP POLICY IF EXISTS "calendar_events_update" ON "calendar_events";
CREATE POLICY "calendar_events_update" ON "calendar_events" FOR UPDATE USING (rls.cal_event_manageable(id)) WITH CHECK (rls.cal_event_manageable(id));
DROP POLICY IF EXISTS "calendar_events_delete" ON "calendar_events";
CREATE POLICY "calendar_events_delete" ON "calendar_events" FOR DELETE USING (rls.cal_event_manageable(id));

-- calendar_event_attendees  [PROJECT  //  event <-> employee; managed by the event creator / heads]
ALTER TABLE "calendar_event_attendees" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "calendar_event_attendees_select" ON "calendar_event_attendees";
CREATE POLICY "calendar_event_attendees_select" ON "calendar_event_attendees" FOR SELECT USING (rls.cal_event_visible(event_id));
DROP POLICY IF EXISTS "calendar_event_attendees_insert" ON "calendar_event_attendees";
CREATE POLICY "calendar_event_attendees_insert" ON "calendar_event_attendees" FOR INSERT WITH CHECK (rls.cal_event_manageable(event_id));
DROP POLICY IF EXISTS "calendar_event_attendees_update" ON "calendar_event_attendees";
CREATE POLICY "calendar_event_attendees_update" ON "calendar_event_attendees" FOR UPDATE USING (rls.cal_event_manageable(event_id)) WITH CHECK (rls.cal_event_manageable(event_id));
DROP POLICY IF EXISTS "calendar_event_attendees_delete" ON "calendar_event_attendees";
CREATE POLICY "calendar_event_attendees_delete" ON "calendar_event_attendees" FOR DELETE USING (rls.cal_event_manageable(event_id));

