-- CreateEnum
CREATE TYPE "ApprovalEntityType" AS ENUM ('LEAVE_APPLICATION', 'COMP_OFF_WORK_REQUEST', 'COMP_OFF_USE_REQUEST', 'REIMBURSEMENT');

-- CreateEnum
CREATE TYPE "ApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ApprovalStage" AS ENUM ('MANAGER', 'HR', 'MANAGEMENT_OVERRIDE');

-- CreateEnum
CREATE TYPE "LeaveType" AS ENUM ('CL', 'SL', 'EL', 'COMP_OFF', 'MATERNITY', 'PATERNITY', 'PMS', 'MISCARRIAGE', 'PROBATION', 'BIRTHDAY_BONUS', 'ANNIVERSARY_BONUS');

-- CreateEnum
CREATE TYPE "LeaveApplicationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CompOffCreditStatus" AS ENUM ('PENDING_WORK_APPROVAL', 'CREDITED', 'USED', 'EXPIRED');

-- CreateTable
CREATE TABLE "hr_approval_requests" (
    "id" TEXT NOT NULL,
    "entity_type" "ApprovalEntityType" NOT NULL,
    "entity_id" TEXT NOT NULL,
    "applicant_id" TEXT NOT NULL,
    "status" "ApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "stages" "ApprovalStage"[],
    "current_stage_index" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hr_approval_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hr_approval_steps" (
    "id" TEXT NOT NULL,
    "approval_request_id" TEXT NOT NULL,
    "stage" "ApprovalStage" NOT NULL,
    "status" "ApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "approver_employee_id" TEXT,
    "decided_at" TIMESTAMP(3),
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hr_approval_steps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hr_leave_balances" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "leave_type" "LeaveType" NOT NULL,
    "accrued" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "used" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "pending" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "carried_forward" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "expiry_date" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hr_leave_balances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hr_leave_accrual_logs" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "leave_type" "LeaveType" NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "reason" TEXT NOT NULL,
    "balance_after" DOUBLE PRECISION NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hr_leave_accrual_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hr_leave_applications" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "leave_type" "LeaveType" NOT NULL,
    "start_date" TIMESTAMP(3) NOT NULL,
    "end_date" TIMESTAMP(3) NOT NULL,
    "half_day" BOOLEAN NOT NULL DEFAULT false,
    "reason" TEXT,
    "status" "LeaveApplicationStatus" NOT NULL DEFAULT 'PENDING',
    "approval_request_id" TEXT,
    "is_planned_override" BOOLEAN NOT NULL DEFAULT false,
    "comp_off_credit_id" TEXT,
    "applied_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_at" TIMESTAMP(3),
    "created_by" TEXT,

    CONSTRAINT "hr_leave_applications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hr_comp_off_credits" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "earned_date" TIMESTAMP(3) NOT NULL,
    "status" "CompOffCreditStatus" NOT NULL DEFAULT 'PENDING_WORK_APPROVAL',
    "expiry_date" TIMESTAMP(3),
    "work_approval_request_id" TEXT,
    "used_in_application_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hr_comp_off_credits_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "hr_approval_requests_entity_type_entity_id_idx" ON "hr_approval_requests"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "hr_approval_requests_applicant_id_idx" ON "hr_approval_requests"("applicant_id");

-- CreateIndex
CREATE INDEX "hr_approval_requests_status_idx" ON "hr_approval_requests"("status");

-- CreateIndex
CREATE INDEX "hr_approval_steps_approval_request_id_idx" ON "hr_approval_steps"("approval_request_id");

-- CreateIndex
CREATE INDEX "hr_approval_steps_status_idx" ON "hr_approval_steps"("status");

-- CreateIndex
CREATE UNIQUE INDEX "hr_leave_balances_employee_id_leave_type_key" ON "hr_leave_balances"("employee_id", "leave_type");

-- CreateIndex
CREATE INDEX "hr_leave_accrual_logs_employee_id_leave_type_created_at_idx" ON "hr_leave_accrual_logs"("employee_id", "leave_type", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "hr_leave_applications_approval_request_id_key" ON "hr_leave_applications"("approval_request_id");

-- CreateIndex
CREATE INDEX "hr_leave_applications_employee_id_leave_type_idx" ON "hr_leave_applications"("employee_id", "leave_type");

-- CreateIndex
CREATE INDEX "hr_leave_applications_employee_id_start_date_end_date_idx" ON "hr_leave_applications"("employee_id", "start_date", "end_date");

-- CreateIndex
CREATE INDEX "hr_leave_applications_status_idx" ON "hr_leave_applications"("status");

-- CreateIndex
CREATE INDEX "hr_comp_off_credits_employee_id_status_idx" ON "hr_comp_off_credits"("employee_id", "status");

-- AddForeignKey
ALTER TABLE "hr_approval_requests" ADD CONSTRAINT "hr_approval_requests_applicant_id_fkey" FOREIGN KEY ("applicant_id") REFERENCES "Employee"("EMPNO") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_approval_steps" ADD CONSTRAINT "hr_approval_steps_approval_request_id_fkey" FOREIGN KEY ("approval_request_id") REFERENCES "hr_approval_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_leave_balances" ADD CONSTRAINT "hr_leave_balances_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "Employee"("EMPNO") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_leave_accrual_logs" ADD CONSTRAINT "hr_leave_accrual_logs_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "Employee"("EMPNO") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_leave_applications" ADD CONSTRAINT "hr_leave_applications_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "Employee"("EMPNO") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_comp_off_credits" ADD CONSTRAINT "hr_comp_off_credits_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "Employee"("EMPNO") ON DELETE CASCADE ON UPDATE CASCADE;

