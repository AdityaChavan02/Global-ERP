-- Soft delete for notifications (the panel's per-item Delete action).
-- Additive, guarded. No RLS change - hr_notifications is self-scoped in the
-- controller, not RLS.

ALTER TABLE "hr_notifications" ADD COLUMN IF NOT EXISTS "deleted_at" TIMESTAMP(3);
