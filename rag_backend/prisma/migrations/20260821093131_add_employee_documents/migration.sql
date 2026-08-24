-- CreateEnum
CREATE TYPE "EmployeeDocumentType" AS ENUM ('ID_PROOF', 'ADDRESS_PROOF', 'EDUCATIONAL_CERTIFICATE', 'EXPERIENCE_LETTER', 'PAN_CARD', 'AADHAAR_CARD', 'PASSPORT', 'BANK_DOCUMENT', 'OFFER_LETTER', 'OTHER');

-- CreateTable
CREATE TABLE "hr_employee_documents" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "document_type" "EmployeeDocumentType" NOT NULL DEFAULT 'OTHER',
    "filename" TEXT NOT NULL,
    "storage_path" TEXT NOT NULL,
    "download_url" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "mime_type" TEXT NOT NULL,
    "uploaded_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hr_employee_documents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "hr_employee_documents_employee_id_idx" ON "hr_employee_documents"("employee_id");

-- AddForeignKey
ALTER TABLE "hr_employee_documents" ADD CONSTRAINT "hr_employee_documents_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "Employee"("EMPNO") ON DELETE CASCADE ON UPDATE CASCADE;

