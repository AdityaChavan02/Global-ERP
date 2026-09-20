-- Persist vendor business escalation matrix rows separately from the form snapshot.
CREATE TABLE IF NOT EXISTS "vendor_escalation_contacts" (
    "id" UUID NOT NULL,
    "registration_request_id" UUID NOT NULL,
    "sr_no" TEXT,
    "department" TEXT NOT NULL,
    "name_of_person" TEXT,
    "designation" TEXT,
    "email_id" TEXT,
    "mobile_no" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vendor_escalation_contacts_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "vendor_escalation_contacts_registration_request_id_idx"
ON "vendor_escalation_contacts"("registration_request_id");

ALTER TABLE "vendor_escalation_contacts"
ADD CONSTRAINT "vendor_escalation_contacts_registration_request_id_fkey"
FOREIGN KEY ("registration_request_id")
REFERENCES "vendor_registration_requests"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;
