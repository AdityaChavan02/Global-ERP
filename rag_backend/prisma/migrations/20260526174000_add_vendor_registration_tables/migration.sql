-- CreateTable
CREATE TABLE "vendor_registration_requests" (
    "id" UUID NOT NULL,
    "form_token" TEXT NOT NULL,
    "vendor_email" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "submission_deadline" TIMESTAMP(3),
    "rejection_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vendor_registration_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendor_registration_data" (
    "id" UUID NOT NULL,
    "registration_request_id" UUID NOT NULL,
    "form_data" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vendor_registration_data_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendor_document_types" (
    "id" UUID NOT NULL,
    "document_name" TEXT NOT NULL,
    "is_mandatory" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vendor_document_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendor_documents" (
    "id" UUID NOT NULL,
    "registration_request_id" UUID NOT NULL,
    "document_type_id" UUID NOT NULL,
    "file_url" TEXT NOT NULL,
    "uploaded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vendor_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendors" (
    "vendor_id" UUID NOT NULL,
    "department_id" TEXT,
    "company_name" TEXT NOT NULL,
    "vendor_category" TEXT NOT NULL,
    "gst_number" TEXT NOT NULL,
    "contact_person_name" TEXT NOT NULL,
    "contact_details" TEXT NOT NULL,
    "created_from_request_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vendors_pkey" PRIMARY KEY ("vendor_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "vendor_registration_requests_form_token_key" ON "vendor_registration_requests"("form_token");

-- CreateIndex
CREATE UNIQUE INDEX "vendor_registration_data_registration_request_id_key" ON "vendor_registration_data"("registration_request_id");

-- CreateIndex
CREATE INDEX "vendor_registration_data_registration_request_id_idx" ON "vendor_registration_data"("registration_request_id");

-- CreateIndex
CREATE INDEX "vendor_documents_registration_request_id_idx" ON "vendor_documents"("registration_request_id");

-- CreateIndex
CREATE INDEX "vendor_documents_document_type_id_idx" ON "vendor_documents"("document_type_id");

-- CreateIndex
CREATE UNIQUE INDEX "vendors_created_from_request_id_key" ON "vendors"("created_from_request_id");

-- CreateIndex
CREATE INDEX "vendors_department_id_idx" ON "vendors"("department_id");

-- CreateIndex
CREATE INDEX "vendors_created_from_request_id_idx" ON "vendors"("created_from_request_id");

-- AddForeignKey
ALTER TABLE "vendor_registration_data" ADD CONSTRAINT "vendor_registration_data_registration_request_id_fkey" FOREIGN KEY ("registration_request_id") REFERENCES "vendor_registration_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_documents" ADD CONSTRAINT "vendor_documents_registration_request_id_fkey" FOREIGN KEY ("registration_request_id") REFERENCES "vendor_registration_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_documents" ADD CONSTRAINT "vendor_documents_document_type_id_fkey" FOREIGN KEY ("document_type_id") REFERENCES "vendor_document_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendors" ADD CONSTRAINT "vendors_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendors" ADD CONSTRAINT "vendors_created_from_request_id_fkey" FOREIGN KEY ("created_from_request_id") REFERENCES "vendor_registration_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;