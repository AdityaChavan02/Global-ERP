-- F6: Document Center. Additive only - a new nullable enum type, two new
-- nullable columns on the existing hr_employee_documents table, and one
-- brand-new table (with its own FK declared inline, same reasoning as the
-- F2 migration: safe to retry via IF NOT EXISTS alone).
DO $$ BEGIN
  CREATE TYPE "DocumentClassification" AS ENUM ('COMPANY', 'PERSONAL');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "hr_employee_documents" ADD COLUMN IF NOT EXISTS "classification" "DocumentClassification";
ALTER TABLE "hr_employee_documents" ADD COLUMN IF NOT EXISTS "source_hr_document_id" TEXT;

CREATE TABLE IF NOT EXISTS "hr_documents" (
    "id" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "storage_path" TEXT NOT NULL,
    "download_url" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "mime_type" TEXT NOT NULL,
    "document_type" "EmployeeDocumentType" NOT NULL DEFAULT 'OTHER',
    "assigned_to_all" BOOLEAN NOT NULL DEFAULT false,
    "assigned_to" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "uploaded_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hr_documents_pkey" PRIMARY KEY ("id")
);

DO $$ BEGIN
  ALTER TABLE "hr_employee_documents" ADD CONSTRAINT "hr_employee_documents_source_hr_document_id_fkey" FOREIGN KEY ("source_hr_document_id") REFERENCES "hr_documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
