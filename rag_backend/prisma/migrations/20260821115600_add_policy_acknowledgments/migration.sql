-- CreateTable
CREATE TABLE "hr_policy_documents" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "filename" TEXT NOT NULL,
    "storage_path" TEXT NOT NULL,
    "download_url" TEXT NOT NULL,
    "content_hash" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "uploaded_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hr_policy_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hr_policy_acknowledgments" (
    "id" TEXT NOT NULL,
    "policy_document_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "content_hash_at_acceptance" TEXT NOT NULL,
    "acknowledged_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ip_address" TEXT,
    "user_agent" TEXT,

    CONSTRAINT "hr_policy_acknowledgments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "hr_policy_documents_title_is_active_idx" ON "hr_policy_documents"("title", "is_active");

-- CreateIndex
CREATE INDEX "hr_policy_acknowledgments_employee_id_idx" ON "hr_policy_acknowledgments"("employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "hr_policy_acknowledgments_policy_document_id_employee_id_key" ON "hr_policy_acknowledgments"("policy_document_id", "employee_id");

-- AddForeignKey
ALTER TABLE "hr_policy_acknowledgments" ADD CONSTRAINT "hr_policy_acknowledgments_policy_document_id_fkey" FOREIGN KEY ("policy_document_id") REFERENCES "hr_policy_documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_policy_acknowledgments" ADD CONSTRAINT "hr_policy_acknowledgments_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "Employee"("EMPNO") ON DELETE CASCADE ON UPDATE CASCADE;

