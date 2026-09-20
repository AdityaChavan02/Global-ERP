-- Phase 4: seed pmg_project_access from existing staffing.
--
-- pmg_project_access is empty; once the project RLS policies go live, a
-- staffed engineer with no grant would lose all visibility of their own
-- project. Backfill one grant per pmg_project_assignments row at
-- visibility 'Basic' + can_edit (preserving today's edit behaviour for
-- staffed engineers; PMG can tighten or raise individual grants after).
--
-- Finance / Delivery / PMG / ADMIN are handled department-wide in the
-- rls.* helper functions, not here.
--
-- Idempotent (ON CONFLICT on the (project_id, employee_id) unique key).
-- Run as postgres:  psql "$DIRECT_URL" -f prisma/sql/002_backfill_pmg_project_access.sql

INSERT INTO "pmg_project_access"
  (id, project_id, employee_id, visibility_level, can_edit, is_active, granted_by, created_at, updated_at)
SELECT
  gen_random_uuid()::text, a.project_id, a.employee_id,
  'Basic', true, true, 'system-backfill-phase4', now(), now()
FROM "pmg_project_assignments" a
ON CONFLICT (project_id, employee_id) DO NOTHING;
