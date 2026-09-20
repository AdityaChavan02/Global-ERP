-- F0.5: add employee/entity/field scope columns to audit_logs so a row can
-- be attributed to the specific employee, entity and field it concerns.
-- Additive and guarded only - no drops, every new column nullable.
ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "targetEmpno" TEXT;
ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "entityType" TEXT;
ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "entityId" TEXT;
ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "fieldName" TEXT;

CREATE INDEX IF NOT EXISTS "audit_logs_targetEmpno_createdAt_idx" ON "audit_logs" ("targetEmpno", "createdAt");
