-- RLS fix: INSERT ... RETURNING rejected by function-based SELECT policies.
--
-- Every Prisma create() emits INSERT ... RETURNING, and Postgres applies the
-- table's SELECT policy to the new row. Where that policy is a STABLE helper
-- that re-queries the same table (cal_event_visible, channel_member), the row
-- is not visible to the helper mid-INSERT, so the write is rejected with
-- "new row violates row-level security policy". tasks was unaffected because
-- its SELECT policy is a plain column expression.
--
-- Fix: prepend a plain-column disjunct (creator / self) that is evaluated
-- against the new row directly, so the creator can always read back their own
-- row. Existing-row visibility is unchanged (the helper is still OR-ed in).
--
-- No schema change. Idempotent. Apply MANUALLY (RUNBOOK section 5):
--   psql "$DIRECT_URL" -1 -v ON_ERROR_STOP=1 -f migration.sql

DROP POLICY IF EXISTS "calendar_events_select" ON "calendar_events";
CREATE POLICY "calendar_events_select" ON "calendar_events"
  FOR SELECT USING (created_by = rls.empno() OR rls.cal_event_visible(id));

DROP POLICY IF EXISTS "channels_select" ON "channels";
CREATE POLICY "channels_select" ON "channels"
  FOR SELECT USING (created_by = rls.empno() OR rls.channel_member(id));

DROP POLICY IF EXISTS "channel_members_select" ON "channel_members";
CREATE POLICY "channel_members_select" ON "channel_members"
  FOR SELECT USING (employee_id = rls.empno() OR rls.channel_member(channel_id));
