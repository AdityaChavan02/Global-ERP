-- Cross-cutting reminders. Additive, guarded, idempotent.
-- Apply RLS_apply.sql after this.

CREATE TABLE IF NOT EXISTS "reminders" (
    "id" TEXT NOT NULL,
    "owner_empno" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "note" TEXT,
    "entity_type" TEXT,
    "entity_id" TEXT,
    "due_at" TIMESTAMP(3) NOT NULL,
    "frequency" TEXT NOT NULL DEFAULT 'ONCE',
    "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
    "last_fired_at" TIMESTAMP(3),
    "next_fire_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "reminders_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "reminders_owner_empno_status_idx" ON "reminders"("owner_empno", "status");
CREATE INDEX IF NOT EXISTS "reminders_next_fire_at_status_idx" ON "reminders"("next_fire_at", "status");
CREATE INDEX IF NOT EXISTS "reminders_entity_type_entity_id_idx" ON "reminders"("entity_type", "entity_id");
