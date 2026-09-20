-- F2: Reimbursements. Brand-new tables only, no ALTER of any existing
-- table or column - fully additive. FKs are declared inline on CREATE
-- TABLE so the whole thing is safe to retry via IF NOT EXISTS alone (no
-- separate ADD CONSTRAINT step that could double-apply on a partial retry).
DO $$ BEGIN
  CREATE TYPE "ReimbursementBillTo" AS ENUM ('PROJECT', 'OFFICE', 'MISC');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "ReimbursementExpenseCategory" AS ENUM ('TRAVEL_CONVEYANCE', 'ACCOMMODATION_REFRESHMENT', 'OTHER');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "ReimbursementStatus" AS ENUM ('PENDING_APPROVAL', 'APPROVED', 'REJECTED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "hr_reimbursements" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "submitted_by_role" TEXT NOT NULL,
    "bill_to" "ReimbursementBillTo" NOT NULL,
    "project_id" TEXT,
    "expense_category" "ReimbursementExpenseCategory" NOT NULL DEFAULT 'OTHER',
    "description" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "status" "ReimbursementStatus" NOT NULL DEFAULT 'PENDING_APPROVAL',
    "approver_empno" TEXT NOT NULL,
    "employee_signed_at" TIMESTAMP(3),
    "approver_signed_at" TIMESTAMP(3),
    "reject_reason" TEXT,
    "pdf_url" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_at" TIMESTAMP(3),

    CONSTRAINT "hr_reimbursements_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "hr_reimbursements_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "Employee"("EMPNO") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "hr_reimbursements_approver_empno_fkey" FOREIGN KEY ("approver_empno") REFERENCES "Employee"("EMPNO") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "hr_reimbursement_files" (
    "id" TEXT NOT NULL,
    "reimbursement_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'RECEIPT',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hr_reimbursement_files_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "hr_reimbursement_files_reimbursement_id_fkey" FOREIGN KEY ("reimbursement_id") REFERENCES "hr_reimbursements"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "hr_reimbursements_employee_id_idx" ON "hr_reimbursements"("employee_id");
CREATE INDEX IF NOT EXISTS "hr_reimbursements_approver_empno_idx" ON "hr_reimbursements"("approver_empno");
CREATE INDEX IF NOT EXISTS "hr_reimbursements_status_idx" ON "hr_reimbursements"("status");
CREATE INDEX IF NOT EXISTS "hr_reimbursement_files_reimbursement_id_idx" ON "hr_reimbursement_files"("reimbursement_id");
