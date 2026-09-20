-- =========================================================================
-- Channels (team chat) -- RLS. Apply MANUALLY after migration.sql.
--   psql -1 -v ON_ERROR_STOP=1 -f this
-- A channel / DM is visible to its members; the owner (or admin) manages
-- membership and archive. SECURITY DEFINER helpers avoid policy recursion.
-- Idempotent.
-- =========================================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'channels') THEN
    RAISE EXCEPTION 'Aborting: run migration.sql first (channels missing)';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION rls.channel_member(p_id text)
  RETURNS boolean LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public AS
$$ SELECT rls.is_admin() OR EXISTS (
     SELECT 1 FROM public.channel_members m WHERE m.channel_id = p_id AND m.employee_id = rls.empno()
   ) $$;

CREATE OR REPLACE FUNCTION rls.channel_manageable(p_id text)
  RETURNS boolean LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = pg_catalog, public AS
$$ SELECT rls.is_admin() OR EXISTS (
     SELECT 1 FROM public.channels c WHERE c.id = p_id AND c.created_by = rls.empno()
   ) OR EXISTS (
     SELECT 1 FROM public.channel_members m WHERE m.channel_id = p_id AND m.employee_id = rls.empno() AND m.role = 'owner'
   ) $$;

GRANT EXECUTE ON FUNCTION rls.channel_member(text) TO erp_app;
GRANT EXECUTE ON FUNCTION rls.channel_manageable(text) TO erp_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON "channels", "channel_members", "channel_messages", "message_attachments" TO erp_app;

-- channels  [PROJECT  //  manager-created named channels + DMs; app enforces the manager-only rule for kind=channel]
ALTER TABLE "channels" ENABLE ROW LEVEL SECURITY;
-- channels  [PROJECT  //  manager-created named channels + DMs; app enforces the manager-only rule for kind=channel]
ALTER TABLE "channels" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "channels_select" ON "channels";
CREATE POLICY "channels_select" ON "channels" FOR SELECT USING (rls.channel_member(id));
DROP POLICY IF EXISTS "channels_insert" ON "channels";
CREATE POLICY "channels_insert" ON "channels" FOR INSERT WITH CHECK (created_by = rls.empno());
DROP POLICY IF EXISTS "channels_update" ON "channels";
CREATE POLICY "channels_update" ON "channels" FOR UPDATE USING (rls.channel_manageable(id)) WITH CHECK (rls.channel_manageable(id));
DROP POLICY IF EXISTS "channels_delete" ON "channels";
CREATE POLICY "channels_delete" ON "channels" FOR DELETE USING (rls.channel_manageable(id));

-- channel_members  [PROJECT  //  membership; owner manages, a member may update their own lastReadAt / leave]
ALTER TABLE "channel_members" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "channel_members_select" ON "channel_members";
CREATE POLICY "channel_members_select" ON "channel_members" FOR SELECT USING (rls.channel_member(channel_id));
DROP POLICY IF EXISTS "channel_members_insert" ON "channel_members";
CREATE POLICY "channel_members_insert" ON "channel_members" FOR INSERT WITH CHECK (rls.channel_manageable(channel_id) OR employee_id = rls.empno());
DROP POLICY IF EXISTS "channel_members_update" ON "channel_members";
CREATE POLICY "channel_members_update" ON "channel_members" FOR UPDATE USING (rls.channel_manageable(channel_id) OR employee_id = rls.empno()) WITH CHECK (rls.channel_manageable(channel_id) OR employee_id = rls.empno());
DROP POLICY IF EXISTS "channel_members_delete" ON "channel_members";
CREATE POLICY "channel_members_delete" ON "channel_members" FOR DELETE USING (rls.channel_manageable(channel_id) OR employee_id = rls.empno());

-- channel_messages  [PROJECT  //  you post as yourself in channels you belong to; edit your own, owner/admin can remove any]
ALTER TABLE "channel_messages" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "channel_messages_select" ON "channel_messages";
CREATE POLICY "channel_messages_select" ON "channel_messages" FOR SELECT USING (rls.channel_member(channel_id));
DROP POLICY IF EXISTS "channel_messages_insert" ON "channel_messages";
CREATE POLICY "channel_messages_insert" ON "channel_messages" FOR INSERT WITH CHECK (author_empno = rls.empno() AND rls.channel_member(channel_id));
DROP POLICY IF EXISTS "channel_messages_update" ON "channel_messages";
CREATE POLICY "channel_messages_update" ON "channel_messages" FOR UPDATE USING (author_empno = rls.empno() OR rls.is_admin()) WITH CHECK (author_empno = rls.empno() OR rls.is_admin());
DROP POLICY IF EXISTS "channel_messages_delete" ON "channel_messages";
CREATE POLICY "channel_messages_delete" ON "channel_messages" FOR DELETE USING (author_empno = rls.empno() OR rls.channel_manageable(channel_id));

-- message_attachments  [PROJECT  //  attachment inherits its message's channel visibility]
ALTER TABLE "message_attachments" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "message_attachments_select" ON "message_attachments";
CREATE POLICY "message_attachments_select" ON "message_attachments" FOR SELECT USING (EXISTS (SELECT 1 FROM channel_messages m WHERE m.id = message_attachments.message_id AND rls.channel_member(m.channel_id)));
DROP POLICY IF EXISTS "message_attachments_insert" ON "message_attachments";
CREATE POLICY "message_attachments_insert" ON "message_attachments" FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM channel_messages m WHERE m.id = message_attachments.message_id AND m.author_empno = rls.empno()));
DROP POLICY IF EXISTS "message_attachments_delete" ON "message_attachments";
CREATE POLICY "message_attachments_delete" ON "message_attachments" FOR DELETE USING (EXISTS (SELECT 1 FROM channel_messages m WHERE m.id = message_attachments.message_id AND (m.author_empno = rls.empno() OR rls.channel_manageable(m.channel_id))));
