CREATE TABLE IF NOT EXISTS "hr_department_emails" (
  "id" TEXT NOT NULL, "department" TEXT NOT NULL, "email" TEXT NOT NULL, "updated_by" TEXT,
  "updated_at" TIMESTAMP(3) NOT NULL, "organization_id" TEXT NOT NULL DEFAULT 'default-org',
  CONSTRAINT "hr_department_emails_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "hr_department_emails_organization_id_department_key" ON "hr_department_emails"("organization_id","department");
CREATE TABLE IF NOT EXISTS "hr_payslip_mail_log" (
  "id" TEXT NOT NULL, "pay_month" INTEGER NOT NULL, "pay_year" INTEGER NOT NULL, "kind" TEXT NOT NULL,
  "recipient" TEXT NOT NULL, "department" TEXT, "emp_nos" TEXT[], "subject" TEXT NOT NULL, "status" TEXT NOT NULL,
  "error" TEXT, "provider_id" TEXT, "sent_by" TEXT, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "organization_id" TEXT NOT NULL DEFAULT 'default-org',
  CONSTRAINT "hr_payslip_mail_log_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "hr_payslip_mail_log_pay_month_pay_year_idx" ON "hr_payslip_mail_log"("pay_month","pay_year");
CREATE TABLE IF NOT EXISTS "hr_payroll_confirmations" (
  "id" TEXT NOT NULL, "pay_month" INTEGER NOT NULL, "pay_year" INTEGER NOT NULL, "scope" TEXT NOT NULL,
  "confirmed_by" TEXT NOT NULL, "confirmed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "organization_id" TEXT NOT NULL DEFAULT 'default-org',
  CONSTRAINT "hr_payroll_confirmations_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "hr_payroll_confirmations_organization_id_pay_month_pay_year_scope_key" ON "hr_payroll_confirmations"("organization_id","pay_month","pay_year","scope");

-- Department mailboxes (payslips for people without a personal email, and for contract workers).
INSERT INTO "hr_department_emails" ("id","department","email","updated_at") VALUES
 (gen_random_uuid()::text,'Lab','lab@enggclusterpune.com',now()),
 (gen_random_uuid()::text,'Laser Shop','laser@enggclusterpune.com',now()),
 (gen_random_uuid()::text,'Store','laser@enggclusterpune.com',now()),
 (gen_random_uuid()::text,'Machine Shop','mktg@enggclusterpune.com',now()),
 (gen_random_uuid()::text,'Marketing','mktg@enggclusterpune.com',now()),
 (gen_random_uuid()::text,'Training & HR','training@enggclusterpune.com',now()),
 (gen_random_uuid()::text,'Housekeeping','training@enggclusterpune.com',now()),
 (gen_random_uuid()::text,'Finance & Compliance','finance@enggclusterpune.com',now())
ON CONFLICT DO NOTHING;
