-- Phase 2 of the project-centric RBAC rollout: relational integrity for the
-- PMG project graph. Adds foreign keys from every pmg_* child table to
-- pmg_projects("projectId"), the indexes RLS policies will need, makes
-- billing/collection entries project-mandatory, and creates
-- project_finance_records for the Finance Invoice OCR feature.
--
-- Pre-migration audit (2026-09-01): ZERO orphan rows, ZERO project_name
-- drift, ZERO null project_id in billing entries, so the FKs apply directly.
-- The denormalised project_name columns are intentionally kept for now.
-- travel_claims is excluded (seed data, separate id scheme) and gets its FK
-- in the Finance phase.
--
-- The guard below re-checks those preconditions and aborts the whole
-- migration (Prisma wraps each migration in a transaction) if prod state
-- ever differs.

DO $$
DECLARE t text; n bigint;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'pmg_project_access','pmg_project_assignments','pmg_scrum_tasks',
    'pmg_premortems','pmg_www_items','pmg_deliverables',
    'pmg_billing_collection_entries','pmg_hod_weekly_updates','pmg_delivery_head_remarks'
  ] LOOP
    EXECUTE format(
      'SELECT count(*) FROM %I x WHERE x.project_id IS NOT NULL AND x.project_id <> '''' AND NOT EXISTS (SELECT 1 FROM pmg_projects p WHERE p."projectId" = x.project_id)', t
    ) INTO n;
    IF n > 0 THEN RAISE EXCEPTION 'Aborting: % has % orphan project_id row(s)', t, n; END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pmg_billing_collection_entries WHERE project_id IS NULL) THEN
    RAISE EXCEPTION 'Aborting: pmg_billing_collection_entries has NULL project_id rows';
  END IF;
END $$;

-- AlterTable
ALTER TABLE "pmg_billing_collection_entries" ALTER COLUMN "project_id" SET NOT NULL;

-- CreateTable
CREATE TABLE "project_finance_records" (
    "id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "record_type" TEXT NOT NULL,
    "invoice_number" TEXT,
    "date" TIMESTAMP(3) NOT NULL,
    "particulars" TEXT,
    "amount" DOUBLE PRECISION NOT NULL,
    "document_url" TEXT,
    "extracted_metadata" JSONB,
    "uploaded_by" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "project_finance_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "project_finance_records_project_id_record_type_idx" ON "project_finance_records"("project_id", "record_type");

-- CreateIndex
CREATE INDEX "pmg_billing_collection_entries_project_id_idx" ON "pmg_billing_collection_entries"("project_id");

-- CreateIndex
CREATE INDEX "pmg_deliverables_project_id_idx" ON "pmg_deliverables"("project_id");

-- CreateIndex
CREATE INDEX "pmg_premortems_project_id_idx" ON "pmg_premortems"("project_id");

-- CreateIndex
CREATE INDEX "pmg_project_access_employee_id_project_id_is_active_idx" ON "pmg_project_access"("employee_id", "project_id", "is_active");

-- CreateIndex
CREATE INDEX "pmg_scrum_tasks_project_id_idx" ON "pmg_scrum_tasks"("project_id");

-- CreateIndex
CREATE INDEX "pmg_www_items_project_id_idx" ON "pmg_www_items"("project_id");

-- AddForeignKey
ALTER TABLE "pmg_project_access" ADD CONSTRAINT "pmg_project_access_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "pmg_projects"("projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pmg_project_assignments" ADD CONSTRAINT "pmg_project_assignments_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "pmg_projects"("projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pmg_scrum_tasks" ADD CONSTRAINT "pmg_scrum_tasks_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "pmg_projects"("projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pmg_premortems" ADD CONSTRAINT "pmg_premortems_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "pmg_projects"("projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pmg_www_items" ADD CONSTRAINT "pmg_www_items_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "pmg_projects"("projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pmg_deliverables" ADD CONSTRAINT "pmg_deliverables_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "pmg_projects"("projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pmg_billing_collection_entries" ADD CONSTRAINT "pmg_billing_collection_entries_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "pmg_projects"("projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pmg_hod_weekly_updates" ADD CONSTRAINT "pmg_hod_weekly_updates_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "pmg_projects"("projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pmg_delivery_head_remarks" ADD CONSTRAINT "pmg_delivery_head_remarks_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "pmg_projects"("projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_finance_records" ADD CONSTRAINT "project_finance_records_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "pmg_projects"("projectId") ON DELETE RESTRICT ON UPDATE CASCADE;

